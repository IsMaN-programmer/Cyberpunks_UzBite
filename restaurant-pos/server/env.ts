import 'dotenv/config'
import {z} from 'zod'
export const env=z.object({
 NODE_ENV:z.enum(['development','test','production']).default('development'),
 DATABASE_URL:z.string().url(),REDIS_URL:z.string().url(),JWT_SECRET:z.string().min(32),
 PORT:z.coerce.number().int().default(3001),POS_STORE:z.string().min(1),ALLOWED_ORIGINS:z.string().default(''),
 GEMINI_API_KEY:z.string().optional(),GEMINI_MODEL:z.string().default('gemini-2.5-flash')
}).parse(process.env)
export const store=env.POS_STORE
