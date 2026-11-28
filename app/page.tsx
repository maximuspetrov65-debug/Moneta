'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePlaidLink, type PlaidLinkOnSuccess } from 'react-plaid-link';
import { createClient } from '@supabase/supabase-js';

type Tx = { transaction_id: string; name: string; merchant_name?: string | null; amount: number; date: string; category?: string[] | null; account_id: string };
type Account = { account_id: string; name: string; mask?: string | null; type: string; subtype?: string | null; balances?: { current?: number | null; iso_currency_code?: string | null } };
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '');

export default function Home() {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [session,setSession]=useState<any>(null);
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [transactions,setTransactions]=useState<Tx[]>([]);
  const [linkToken,setLinkToken]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [period,setPeriod]=useState('30');
  const [authMode,setAuthMode]=useState<'signin'|'signup'>('signup');

  useEffect(()=>{supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe();},[]);
  const refresh=useCallback(async()=>{
    if(!session?.access_token)return;
    const headers={Authorization:`Bearer ${session.access_token}`};
    const [a,t]=await Promise.all([fetch('/api/accounts',{headers}),fetch(`/api/transactions?days=${period}`,{headers})]);
    if(a.ok)setAccounts((await a.json()).accounts||[]);
    if(t.ok)setTransactions((await t.json()).transactions||[]);
  },[session,period]);
  useEffect(()=>{refresh()},[refresh]);

  async function auth(e:React.FormEvent){
    e.preventDefault();setBusy(true);setMessage('');
    const fn=authMode==='signup'?supabase.auth.signUp({email,password}):supabase.auth.signInWithPassword({email,password});
    const {data,error}=await fn;
    setBusy(false);
    if(error){setMessage(error.message);return}
    if(authMode==='signup'&&!data.session){setMessage('Check your email to confirm your account, then sign in.');return}
    setSession(data.session);setMessage(authMode==='signup'?'Account created.':'Signed in.');
  }
  async function startLink(){
    if(!session?.access_token)return;
    setBusy(true);setMessage('');
    const r=await fetch('/api/plaid/create-link-token',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`}});
    const d=await r.json();setBusy(false);
    if(!r.ok){setMessage(d.error||'Could not start bank connection.');return}
    setLinkToken(d.link_token);
  }
  const onSuccess:PlaidLinkOnSuccess=useCallback(async(public_token,metadata)=>{
    setBusy(true);setMessage('');
    const r=await fetch('/api/plaid/exchange-public-token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({public_token, institution:metadata.institution?.name})});
    const d=await r.json();setBusy(false);setLinkToken(null);
    if(!r.ok){setMessage(d.error||'Bank connection failed.');return}
    setMessage('Bank connected. Syncing available transactions…');await refresh();
  },[session,refresh]);
  const plaid=usePlaidLink({token:linkToken,onSuccess, onExit:()=>setLinkToken(null)});
  useEffect(()=>{if(linkToken&&plaid.ready)plaid.open()},[linkToken,plaid.ready,plaid.open]);

  const total=useMemo(()=>accounts.reduce((s,a)=>s+(a.balances?.current||0),0),[accounts]);
  const spend=useMemo(()=>transactions.filter(t=>t.amount>0).reduce((s,t)=>s+t.amount,0),[transactions]);
  const income=useMemo(()=>transactions.filter(t=>t.amount<0).reduce((s,t)=>s+Math.abs(t.amount),0),[transactions]);
  const grouped=useMemo(()=>{const m=new Map<string,number>();transactions.filter(t=>t.amount>0).forEach(t=>{const k=t.category?.[0]||'Other';m.set(k,(m.get(k)||0)+t.amount)});return [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)},[transactions]);

  async function signOut(){await supabase.auth.signOut();setSession(null);setAccounts([]);setTransactions([])}
  if(!session)return <main className="authshell"><div className="brand"><span className="mark">M</span> moneta</div><section className="authcard"><span className="kicker">PERSONAL FINANCE · UNITED STATES</span><h1>Your money,<br/><em>in focus.</em></h1><p className="muted">Create an account and securely connect your US bank through Plaid Link.</p><div className="tabs"><button className={authMode==='signup'?'active':''} onClick={()=>setAuthMode('signup')}>Create account</button><button className={authMode==='signin'?'active':''} onClick={()=>setAuthMode('signin')}>Sign in</button></div><form onSubmit={auth}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete={authMode==='signup'?'new-password':'current-password'}/></label><button className="primary" disabled={busy}>{busy?'Please wait…':authMode==='signup'?'Create secure account':'Sign in'}</button></form>{message&&<p className="message">{message}</p>}<div className="security">🔒 Bank login happens in Plaid-hosted Link. Moneta never asks for your bank password or card CVV.</div></section><footer>MONETA · US BANK CONNECTIONS</footer></main>;

  return <main className="app"><aside className="sidebar"><a className="brand" href="#"><span className="mark">M</span> moneta</a><div className="sidegroup"><small>WORKSPACE</small><a className="selected">◫ Overview</a><a href="#accounts">▣ Accounts</a><a href="#transactions">↔ Transactions</a><a href="#spending">◷ Spending</a></div><div className="sidebottom"><div className="user"><span className="avatar">{email.slice(0,1).toUpperCase()||'U'}</span><div><b>{session.user.email}</b><small>Personal account</small></div></div><button className="logout" onClick={signOut}>Sign out</button></div></aside><section className="content"><header><div><span className="kicker">YOUR FINANCIAL OVERVIEW</span><h1>Good to see you.</h1></div><button className="primary small" onClick={startLink} disabled={busy}>{busy?'Connecting…':'+ Connect bank'}</button></header>{message&&<div className="notice">{message}</div>}<div className="metrics"><article><span>Connected balance</span><strong>{total.toLocaleString('en-US',{style:'currency',currency:'USD'})}</strong><small>{accounts.length} linked accounts</small></article><article><span>Money out · {period} days</span><strong>{spend.toLocaleString('en-US',{style:'currency',currency:'USD'})}</strong><small>Based on imported transactions</small></article><article><span>Money in · {period} days</span><strong>{income.toLocaleString('en-US',{style:'currency',currency:'USD'})}</strong><small>Income and credits</small></article></div><section className="panel" id="accounts"><div className="panelhead"><div><h2>Connected accounts</h2><p>Your linked checking, savings and credit accounts.</p></div><button className="ghost" onClick={startLink}>＋ Add account</button></div>{accounts.length===0?<div className="empty"><div className="emptyicon">▣</div><b>No accounts connected yet</b><p>Connect a US bank to import available balances and transactions.</p><button className="primary" onClick={startLink}>Connect a bank securely</button></div>:<div className="accountlist">{accounts.map(a=><div className="accountrow" key={a.account_id}><span className="bankicon">▤</span><div className="accountinfo"><b>{a.name}</b><small>{a.type}{a.subtype?' · '+a.subtype:''} ···· {a.mask||'—'}</small></div><strong>{(a.balances?.current??0).toLocaleString('en-US',{style:'currency',currency:a.balances?.iso_currency_code||'USD'})}</strong></div>)}</div>}</section><section className="panel" id="transactions"><div className="panelhead"><div><h2>Transactions</h2><p>Latest bank activity imported via Plaid.</p></div><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div>{transactions.length===0?<div className="empty compact"><p>Transactions appear here after you connect an account and Plaid syncs your data.</p></div>:<div className="txlist">{transactions.map(t=><div className="txrow" key={t.transaction_id}><span className="txsymbol">{t.amount>0?'↘':'↗'}</span><div className="txdesc"><b>{t.merchant_name||t.name}</b><small>{t.date} · {t.category?.join(' / ')||'Uncategorized'}</small></div><strong className={t.amount<0?'positive':''}>{(t.amount*-1).toLocaleString('en-US',{style:'currency',currency:'USD'})}</strong></div>)}</div>}</section><section className="panel" id="spending"><div className="panelhead"><div><h2>Spending categories</h2><p>Category totals from your imported transactions.</p></div></div>{grouped.length===0?<div className="empty compact"><p>Connect an account to see your spending breakdown.</p></div>:<div className="categories">{grouped.map(([name,value])=><div className="category" key={name}><div><b>{name}</b><span>{value.toLocaleString('en-US',{style:'currency',currency:'USD'})}</span></div><div className="track"><i style={{width:`${Math.min(100,value/Math.max(...grouped.map(g=>g[1]))*100)}%`}}/></div>)}</div>}</section><p className="footnote">Bank data is provided with your permission through Plaid. Balances and transactions may be delayed or subject to bank availability. Moneta is a budgeting dashboard, not a bank.</p></section></main>;
      }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            }
