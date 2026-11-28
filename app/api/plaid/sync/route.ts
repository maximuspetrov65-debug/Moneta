import { NextResponse } from 'next/server';
import { plaid, requireUser, decryptToken } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const { data: items, error } = await supabaseAdmin.from('plaid_items').select('item_id,access_token_encrypted').eq('user_id',user.id).eq('status','active');
    if (error) throw error;
    for (const item of items || []) {
      const access_token = decryptToken(item.access_token_encrypted);
      const accounts = await plaid.accountsGet({ access_token });
      await supabaseAdmin.from('plaid_accounts').upsert((accounts.data.accounts||[]).map(a=>({
        user_id:user.id,item_id:item.item_id,account_id:a.account_id,name:a.name,mask:a.mask,type:a.type,subtype:a.subtype,
        current_balance:a.balances.current,available_balance:a.balances.available,currency:a.balances.iso_currency_code
      })),{onConflict:'account_id'});
      let cursor: string | undefined;
      let more = true;
      while (more) {
        const page = await plaid.transactionsSync({ access_token, cursor, count: 250 });
        const added = page.data.added || [];
        const modified = page.data.modified || [];
        const removed = page.data.removed || [];
        const rows = [...added,...modified].map(t=>({
          user_id:user.id,item_id:item.item_id,transaction_id:t.transaction_id,account_id:t.account_id,
          name:t.name,merchant_name:t.merchant_name,amount:t.amount,date:t.date,category:t.personal_finance_category?.primary || t.category?.[0] || null,
          pending:t.pending
        }));
        if(rows.length) await supabaseAdmin.from('plaid_transactions').upsert(rows,{onConflict:'transaction_id'});
        if(removed.length) await supabaseAdmin.from('plaid_transactions').delete().in('transaction_id',removed.map(x=>x.transaction_id)).eq('user_id',user.id);
        cursor=page.data.next_cursor;more=page.data.has_more;
      }
    }
    return NextResponse.json({ synced: true });
  } catch(e:any) {
    console.error('sync:',e?.response?.data||e.message);
    return NextResponse.json({error:'Sync failed. Check server logs and Plaid access.'},{status:500});
  }
}
