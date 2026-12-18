import dotenv from 'dotenv';
import path from 'node:path';
import { createApp } from './app.js';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const port = Number(process.env.PORT || 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`FPT Kỳ 7 API + MCP listening on http://localhost:${port}`);
});
