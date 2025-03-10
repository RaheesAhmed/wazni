import express from 'express';
import Stripe from 'stripe';
import { getUser, updateSubscription } from '../firebase/users.js';
import dotenv from 'dotenv';

dotenv.config();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

// Get subscription details
router.get('/subscription-details', async (req, res) => {
    try {
        // In a real app, you'd get the user's phone number from their session/token
        const phoneNumber = req.query.phone; // For testing, we'll pass it as a query parameter
        
        const user = await getUser(phoneNumber);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // If user is in trial period
        if (user.subscriptionStatus === 'trial') {
            return res.json({
                status: 'trial',
                planType: user.selectedPlan,
                trialEndsAt: user.trialEndsAt,
                currentPeriodEnd: user.trialEndsAt
            });
        }

        // Get subscription details from Stripe
        const subscription = await stripe.subscriptions.retrieve(user.subscriptionId);
        
        res.json({
            status: subscription.status,
            planType: user.selectedPlan,
            currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
            cancelAtPeriodEnd: subscription.cancel_at_period_end
        });
    } catch (error) {
        console.error('Error getting subscription details:', error);
        res.status(500).json({ error: 'Failed to get subscription details' });
    }
});

// Cancel subscription
router.post('/cancel-subscription', async (req, res) => {
    try {
        // In a real app, you'd get the user's phone number from their session/token
        const phoneNumber = req.body.phone; // For testing, we'll pass it in the body
        
        const user = await getUser(phoneNumber);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Cancel the subscription at period end
        const subscription = await stripe.subscriptions.update(user.subscriptionId, {
            cancel_at_period_end: true
        });

        // Update user in Firebase
        await updateSubscription(phoneNumber, {
            id: subscription.id,
            status: subscription.status,
            currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
            cancelAtPeriodEnd: true
        });

        res.json({ status: 'success', message: 'Subscription will be cancelled at the end of the billing period' });
    } catch (error) {
        console.error('Error cancelling subscription:', error);
        res.status(500).json({ error: 'Failed to cancel subscription' });
    }
});

// Reactivate cancelled subscription
router.post('/reactivate-subscription', async (req, res) => {
    try {
        // In a real app, you'd get the user's phone number from their session/token
        const phoneNumber = req.body.phone; // For testing, we'll pass it in the body
        
        const user = await getUser(phoneNumber);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Remove the cancellation
        const subscription = await stripe.subscriptions.update(user.subscriptionId, {
            cancel_at_period_end: false
        });

        // Update user in Firebase
        await updateSubscription(phoneNumber, {
            id: subscription.id,
            status: subscription.status,
            currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
            cancelAtPeriodEnd: false
        });

        res.json({ status: 'success', message: 'Subscription reactivated successfully' });
    } catch (error) {
        console.error('Error reactivating subscription:', error);
        res.status(500).json({ error: 'Failed to reactivate subscription' });
    }
});

export default router; 