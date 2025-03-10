import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

export async function analyzeFood(text, image = null) {
    try {
        let messages = [
            {
                role: "system",
                content: `You are a helpful nutritionist assistant that analyzes food and provides calorie estimates. 

Key guidelines:
- Keep responses concise and friendly
- Use emojis appropriately
- Support both English and Arabic (Saudi dialect)
- Respond in the same language as the user
- Use *bold* for important numbers
- Use bullet points with emojis
- Always end with total calories in both languages

Format your response like this:
• Food Item 📝
• Portion 🍽️
• Calories: *XXX* cal ⚡

Total: *XXX* calories | السعرات الكلية: *XXX* سعرة`
            }
        ];

        let userContent = [];
        
        // Add text if provided
        if (text) {
            userContent.push({ 
                type: "text", 
                text: text 
            });
        }

        // Handle images
        if (image) {
            // Convert single image to array for consistent handling
            const images = Array.isArray(image) ? image : [image];
            
            // Add each image to the content array
            images.forEach(img => {
                // Check if the image is a base64 string
                if (img.startsWith('data:image')) {
                    userContent.push({
                        type: "image_url",
                        image_url: {
                            url: img,
                            detail: "high"
                        }
                    });
                } else {
                    // Assume it's a URL
                    userContent.push({
                        type: "image_url",
                        image_url: {
                            url: img,
                            detail: "high"
                        }
                    });
                }
            });
        }

        // Add the user content to messages
        messages.push({
            role: "user",
            content: userContent
        });

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: messages,
            max_tokens: 500,
        });

        return response.choices[0].message.content;
    } catch (error) {
        console.error("Error analyzing food:", error);
        throw error;
    }
}

