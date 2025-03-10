import Stripe from 'stripe';
import dotenv from 'dotenv';

dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Create or update products and prices
export async function setupStripePlans() {
    try {
        // Create or update yearly plan
        const yearlyProduct = await stripe.products.create({
            name: 'Wazni Yearly Plan',
            description: 'AI-powered calorie tracking with 60% discount, billed annually',
            metadata: {
                type: 'yearly',
                features: 'Full access to AI calorie tracking, Image recognition, Daily summaries'
            }
        });

        const yearlyPrice = await stripe.prices.create({
            product: yearlyProduct.id,
            unit_amount: 3990, // $39.90 for the year (3.99 * 10)
            currency: 'usd',
            recurring: {
                interval: 'year',
                trial_period_days: 3
            },
            metadata: {
                plan: 'yearly'
            }
        });

        // Create or update monthly plan
        const monthlyProduct = await stripe.products.create({
            name: 'Wazni Monthly Plan',
            description: 'AI-powered calorie tracking, billed monthly',
            metadata: {
                type: 'monthly',
                features: 'Full access to AI calorie tracking, Image recognition, Daily summaries'
            }
        });

        const monthlyPrice = await stripe.prices.create({
            product: monthlyProduct.id,
            unit_amount: 999, // $9.99
            currency: 'usd',
            recurring: {
                interval: 'month',
                trial_period_days: 3
            },
            metadata: {
                plan: 'monthly'
            }
        });

        return {
            yearly: {
                productId: yearlyProduct.id,
                priceId: yearlyPrice.id
            },
            monthly: {
                productId: monthlyProduct.id,
                priceId: monthlyPrice.id
            }
        };
    } catch (error) {
        console.error('Error setting up Stripe plans:', error);
        throw error;
    }
}

// Function to create a checkout session
export async function createCheckoutSession(priceId) {
    try {
        console.log('Creating checkout session for price:', priceId);
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            mode: 'subscription',
            success_url: `${process.env.DOMAIN}/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.DOMAIN}/pricing`,
            allow_promotion_codes: true,
            billing_address_collection: 'required',
            phone_number_collection: {
                enabled: true,
            },
        });

        console.log('Checkout session created:', session.id);
        return session;
    } catch (error) {
        console.error('Error creating checkout session:', error);
        throw error;
    }
} 