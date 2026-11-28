import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
export async function GET(req:Request){
  try{const user=await requireUser(req);const {data,error}=await supabaseAdmin.from('plaid_accounts').select('*').eq('user_id',user.id).order('name');if(error)throw error;return NextResponse.json({accounts:(data||[]).map(a=>({account_id:a.account_id,name:a.name,mask:a.mask,type:a.type,subtype:a.subtype,balances:{current:a.current_balance,iso_currency_code:a.currency}}))})}
  catch{return NextResponse.json({error:'Unauthorized'},{status:401})}
}
