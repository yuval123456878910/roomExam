import { createApp } from './server/app.js';

const port = Number(process.env.PORT) || 3000;
createApp().listen(port, '0.0.0.0', (error) => {
  if (error) throw error;
  console.log(`Room Set Builder is listening on port ${port}`);
  if (!process.env.GEMINI_API_KEY) console.log('GEMINI_API_KEY is not set, sets will use the Demo mode rules');
  if (!process.env.APP_PASSWORD) console.log('APP_PASSWORD is not set, AI routes are locked');
});
