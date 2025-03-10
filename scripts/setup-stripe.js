import { setupStripePlans } from '../stripe/products.js';

async function initializeStripe() {
    try {
        console.log('Setting up Stripe products and prices...');
        const plans = await setupStripePlans();
        console.log('Successfully created Stripe products and prices:');
        console.log(JSON.stringify(plans, null, 2));
        
        // Store these IDs in your environment variables or database
        console.log('\nAdd these values to your .env file:');
        console.log(`STRIPE_YEARLY_PRICE_ID=${plans.yearly.priceId}`);
        console.log(`STRIPE_MONTHLY_PRICE_ID=${plans.monthly.priceId}`);
    } catch (error) {
        console.error('Failed to set up Stripe products:', error);
    }
}

initializeStripe(); 