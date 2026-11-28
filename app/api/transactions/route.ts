import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
export async function GET(req:Request){
  try{const user=await requireUser(req);const days=Math.min(90,Math.max(1,Number(new URL(req.url).searchParams.get('days')||30)));const since=new Date(Date.now()-days*86400000).toISOString().slice(0,10);const {data,error}=await supabaseAdmin.from('plaid_transactions').select('*').eq('user_id',user.id).gte('date',since).order('date',{ascending:false}).limit(500);if(error)throw error;return NextResponse.json({transactions:(data||[]).map(t=>({transaction_id:t.transaction_id,name:t.name,merchant_name:t.merchant_name,amount:t.amount,date:t.date,category:t.category?[t.category]:[],account_id:t.account_id}))})}
  catch{return NextResponse.json({error:'Unauthorized'},{status:401})}
}
