import express from 'express';
import { createCheckoutSession } from '../stripe/products.js';
import { createOrUpdateUser, updateSubscription } from '../firebase/users.js';
import { sendWelcomeMessage } from '../whatsapp/whatsapp_integration.js';
import Stripe from 'stripe';
import dotenv from 'dotenv';

dotenv.config();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

// Create a checkout session
router.post('/create-checkout-session', async (req, res) => {
    try {
        console.log('Received request for checkout session:', req.body);
        const { priceId, plan } = req.body;

        if (!priceId) {
            return res.status(400).json({ error: 'Price ID is required' });
        }

        // Create a checkout session
        const session = await createCheckoutSession(priceId);
        console.log('Created checkout session:', session.id);

        res.json({ id: session.id });
    } catch (error) {
        console.error('Error creating checkout session:', error);
        res.status(500).json({ error: 'Failed to create checkout session' });
    }
});

// Webhook to handle Stripe events
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
        event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }

    console.log('Received Stripe webhook event:', event.type);

    // Handle the event
    try {
        switch (event.type) {
            case 'checkout.session.completed':
                const session = event.data.object;
                console.log('Checkout session completed:', session.id);
                
                if (!session.customer_details || !session.customer_details.phone) {
                    console.error('No phone number found in session:', session.id);
                    throw new Error('No phone number found in checkout session');
                }
                
                // Get customer's phone number from the session and format it
                const rawPhone = session.customer_details.phone;
                // Remove any spaces and ensure it starts with a plus
                let customerPhone = rawPhone.replace(/\s+/g, '');
                if (!customerPhone.startsWith('+')) {
                    customerPhone = '+' + customerPhone;
                }
                
                console.log('Creating/updating user with phone:', customerPhone);
                
                // Get subscription details
                const subscription = await stripe.subscriptions.retrieve(session.subscription);
                console.log('Retrieved subscription:', subscription.id);
                
                // Get the price ID from the subscription
                const priceId = subscription.items.data[0].price.id;
                console.log('Price ID from subscription:', priceId);
                
                // Determine plan type from the price ID
                const planType = priceId === process.env.STRIPE_YEARLY_PRICE_ID ? 'yearly' : 'monthly';
                console.log('Plan type:', planType);
                
                // Update user subscription status
                await createOrUpdateUser(customerPhone, {
                    subscriptionStatus: 'active',
                    subscriptionId: session.subscription,
                    planType: planType,
                    currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
                    paymentStatus: 'paid',
                    stripeCustomerId: session.customer,
                    updatedAt: new Date().toISOString()
                });
                console.log('User created/updated in Firebase');

                // Send welcome message on WhatsApp
                await sendWelcomeMessage(customerPhone);
                console.log('Welcome message sent to WhatsApp');
                break;

            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                const subEvent = event.data.object;
                console.log('Subscription updated:', subEvent.id);
                
                // Get customer's phone number from metadata or customer object
                const phone = subEvent.metadata.phone || await getCustomerPhone(subEvent.customer);
                
                await updateSubscription(phone, {
                    id: subEvent.id,
                    status: subEvent.status,
                    currentPeriodEnd: new Date(subEvent.current_period_end * 1000).toISOString(),
                    cancelAtPeriodEnd: subEvent.cancel_at_period_end
                });
                break;
        }

        res.json({ received: true });
    } catch (error) {
        console.error('Error processing webhook:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

async function getCustomerPhone(customerId) {
    const customer = await stripe.customers.retrieve(customerId);
    return customer.phone || customer.metadata.phone;
}

export default router; 