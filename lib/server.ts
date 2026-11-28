import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const env = (process.env.PLAID_ENV || 'sandbox').toLowerCase();
export const plaid = new PlaidApi(new Configuration({basePath:PlaidEnvironments[env as keyof typeof PlaidEnvironments]||PlaidEnvironments.sandbox,baseOptions:{headers:{'PLAID-CLIENT-ID':process.env.PLAID_CLIENT_ID!,'PLAID-SECRET':process.env.PLAID_SECRET!}}}));
export async function requireUser(req:Request){
  const token=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'');
  if(!token)throw new Error('Missing bearer token');
  const supabase=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user)throw new Error('Invalid session');
  return data.user;
}
function key(){const k=Buffer.from(process.env.TOKEN_ENCRYPTION_KEY||'','base64');if(k.length!==32)throw new Error('TOKEN_ENCRYPTION_KEY must be 32-byte base64');return k}
export function encryptToken(value:string){const iv=crypto.randomBytes(12);const cipher=crypto.createCipheriv('aes-256-gcm',key(),iv);const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return [iv.toString('base64'),cipher.getAuthTag().toString('base64'),encrypted.toString('base64')].join('.')}
export function decryptToken(value:string){const [iv,tag,data]=value.split('.');const decipher=crypto.createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'base64'));decipher.setAuthTag(Buffer.from(tag,'base64'));return Buffer.concat([decipher.update(Buffer.from(data,'base64')),decipher.final()]).toString('utf8')}
