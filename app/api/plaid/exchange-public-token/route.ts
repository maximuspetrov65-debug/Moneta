import { NextResponse } from 'next/server';
import { plaid, requireUser, encryptToken } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const { public_token, institution } = await req.json();
    if (!public_token) return NextResponse.json({ error: 'Missing public token' }, { status: 400 });
    const exchanged = await plaid.itemPublicTokenExchange({ public_token });
    const itemId = exchanged.data.item_id;
    const encrypted = encryptToken(exchanged.data.access_token);
    const { error } = await supabaseAdmin.from('plaid_items').upsert({
      user_id: user.id, item_id: itemId, access_token_encrypted: encrypted,
      institution_name: institution || 'Connected institution', status: 'active'
    }, { onConflict: 'item_id' });
    if (error) throw error;
    // Initial sync is requested immediately; webhook sync keeps data current.
    await fetch(new URL('/api/plaid/sync', req.url), { method:'POST', headers:{Authorization:req.headers.get('Authorization')||''} });
    return NextResponse.json({ connected: true });
  } catch (e: any) {
    console.error('exchange token:', e?.response?.data || e.message);
    return NextResponse.json({ error: 'Could not securely save bank connection.' }, { status: 500 });
  }
}
