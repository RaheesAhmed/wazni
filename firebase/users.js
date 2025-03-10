import admin from 'firebase-admin';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

dotenv.config();

// Get the current file's directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read the service account key
const serviceAccountPath = join(__dirname, '..', 'serviceAccountKey.json');
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

export async function createOrUpdateUser(phoneNumber, data) {
    try {
        console.log('Creating/updating user in Firebase:', { phoneNumber, ...data });
        const userRef = db.collection('users').doc(phoneNumber);
        const userDoc = await userRef.get();

        if (!userDoc.exists) {
            // Create new user
            await userRef.set({
                phoneNumber,
                createdAt: new Date().toISOString(),
                subscriptionStatus: 'trial',
                trialEndsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days from now
                ...data
            });
            console.log('Created new user in Firebase:', phoneNumber);
        } else {
            // Update existing user
            await userRef.update({
                updatedAt: new Date().toISOString(),
                ...data
            });
            console.log('Updated existing user in Firebase:', phoneNumber);
        }

        return { success: true, phoneNumber };
    } catch (error) {
        console.error('Error creating/updating user:', error);
        throw error;
    }
}

export async function updateSubscription(phoneNumber, subscriptionData) {
    try {
        console.log('Updating subscription in Firebase:', { phoneNumber, ...subscriptionData });
        const userRef = db.collection('users').doc(phoneNumber);
        await userRef.update({
            subscriptionId: subscriptionData.id,
            subscriptionStatus: subscriptionData.status,
            planType: subscriptionData.planType, // 'yearly' or 'monthly'
            currentPeriodEnd: subscriptionData.currentPeriodEnd,
            updatedAt: new Date().toISOString()
        });
        console.log('Updated subscription in Firebase:', phoneNumber);

        return { success: true, phoneNumber };
    } catch (error) {
        console.error('Error updating subscription:', error);
        throw error;
    }
}

export async function getUser(phoneNumber) {
    try {
        console.log('Getting user from Firebase:', phoneNumber);
        const userRef = db.collection('users').doc(phoneNumber);
        const userDoc = await userRef.get();

        if (!userDoc.exists) {
            console.log('User not found in Firebase:', phoneNumber);
            return null;
        }

        const userData = { id: userDoc.id, ...userDoc.data() };
        console.log('Retrieved user from Firebase:', phoneNumber);
        return userData;
    } catch (error) {
        console.error('Error getting user:', error);
        throw error;
    }
}

export async function checkSubscriptionStatus(phoneNumber) {
    try {
        console.log('Checking subscription status for:', phoneNumber);
        const user = await getUser(phoneNumber);
        
        if (!user) {
            return { isActive: false, message: 'User not found' };
        }

        // Check if user is in trial period
        if (user.subscriptionStatus === 'trial') {
            const trialEnds = new Date(user.trialEndsAt);
            if (trialEnds > new Date()) {
                return { 
                    isActive: true, 
                    message: 'Trial active',
                    trialEndsAt: user.trialEndsAt
                };
            }
        }

        // Check if subscription is active
        if (user.subscriptionStatus === 'active' && new Date(user.currentPeriodEnd) > new Date()) {
            return { 
                isActive: true, 
                message: 'Subscription active',
                currentPeriodEnd: user.currentPeriodEnd
            };
        }

        return { 
            isActive: false, 
            message: 'No active subscription',
            subscriptionStatus: user.subscriptionStatus
        };
    } catch (error) {
        console.error('Error checking subscription status:', error);
        throw error;
    }
} 