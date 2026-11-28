import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
// Production TODO: validate Plaid webhook signature (Plaid-Verification) before processing.
export async function POST(req: Request) {
  const body = await req.json();
  if (body.webhook_type === 'TRANSACTIONS' && ['SYNC_UPDATES_AVAILABLE','DEFAULT_UPDATE'].includes(body.webhook_code)) {
    const { data: item } = await supabaseAdmin.from('plaid_items').select('user_id').eq('item_id',body.item_id).single();
    if (item) {
      // Queue a background job in production; this starter exposes a manual authenticated sync.
      console.log('Plaid transaction update available for item',body.item_id,'user',item.user_id);
    }
  }
  return NextResponse.json({received:true});
}
