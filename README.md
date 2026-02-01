# Wazni.ai

A powerful AI-powered food analysis platform with WhatsApp integration and subscription management.

## Features

- 🤖 WhatsApp Chatbot Integration
- 🍽️ AI-Powered Food Analysis
- 💳 Stripe Payment Integration
- 📊 Subscription Management
- 🔐 Firebase Authentication
- 🌐 RESTful API Endpoints

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- WhatsApp Business API account
- Stripe account
- Firebase account

## Environment Variables

Rename the `.env.example` file to `.env` and fill in the variables.

## Installation

1. Clone the repository:

```bash
git clone https://github.com/raheesahmed/wazni.git
cd wazni.ai
```

2. Install dependencies:

```bash
npm install
```

3. Set up environment variables as described above.

4. Start the server:

```bash
npm start
```

## API Endpoints

### WhatsApp Integration

- `GET /webhook` - WhatsApp webhook verification
- `POST /webhook` - Handle incoming WhatsApp messages

### Food Analysis

- `POST /api/analyze-food` - Analyze food through text or image
  - Required fields:
    - `phone`: User's phone number
    - `message` or `image`: Food description or image

### Payment & Subscription

- `/api/stripe` - Stripe payment routes
- `/api/subscription` - Subscription management routes

### Web Pages

- `/` - Home page
- `/pricing` - Subscription pricing page
- `/success` - Payment success page
- `/manage-subscription` - Subscription management page
- `/chat` - Chat test page
- `/health` - Server health check

## Project Structure

```
wazni.ai/
├── index.js                    # Main application entry
├── whatsapp/
│   ├── chatbot.js             # WhatsApp chatbot logic
│   └── whatsapp_integration.js # WhatsApp API integration
├── routes/
│   ├── stripe.js              # Stripe payment routes
│   └── subscription.js        # Subscription routes
├── firebase/
│   ├── admin.js               # Firebase admin setup
│   ├── connection.js          # Firebase connection
│   └── users.js               # User management
├── public/                    # Static files
└── scripts/                   # Utility scripts
```

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support, email support@wazni.ai or open an issue in the GitHub repository.


Key fixes made:
- Fixed the title formatting issue ("markdeon foraty" → proper README)
- Corrected nested code block syntax
- Fixed unmatched backticks in the Contributing section
- Removed the stray `#` at the end
- Ensured consistent spacing and formatting throughout
- Properly closed all code blocks
