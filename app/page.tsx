
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import type { PlaidLinkOnSuccess } from 'react-plaid-link';
import { createClient } from '@supabase/supabase-js';

type Account = {
  account_id: string;
  name: string;
  mask?: string | null;
  type: string;
  subtype?: string | null;
  balances?: {
    current?: number | null;
    iso_currency_code?: string | null;
  };
};

type Tx = {
  transaction_id: string;
  name: string;
  merchant_name?: string | null;
  amount: number;
  date: string;
  category?: string[] | null;
  account_id: string;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey)
    : null;

export default function Home() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [session, setSession] = useState<any>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [period, setPeriod] = useState('30');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!session?.access_token) return;

    const headers = {
      Authorization: `Bearer ${session.access_token}`,
    };

    try {
      const [accountsResponse, transactionsResponse] =
        await Promise.all([
          fetch('/api/accounts', { headers }),
          fetch(`/api/transactions?days=${period}`, { headers }),
        ]);

      if (accountsResponse.ok) {
        const data = await accountsResponse.json();
        setAccounts(data.accounts || []);
      }

      if (transactionsResponse.ok) {
        const data = await transactionsResponse.json();
        setTransactions(data.transactions || []);
      }
    } catch {
      setMessage('Unable to load financial data.');
    }
  }, [session, period]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!supabase) {
      setMessage('Supabase environment variables are missing.');
      return;
    }

    setBusy(true);
    setMessage('');

    const result =
      authMode === 'signup'
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({
            email,
            password,
          });

    setBusy(false);

    if (result.error) {
      setMessage(result.error.message);
      return;
    }

    if (authMode === 'signup' && !result.data.session) {
      setMessage('Check your email to confirm your account.');
      return;
    }

    setSession(result.data.session);
    setMessage(
      authMode === 'signup'
        ? 'Account created successfully.'
        : 'Welcome back!'
    );
  }

  async function startLink() {
    if (!session?.access_token) return;

    setBusy(true);
    setMessage('');

    try {
      const response = await fetch(
        '/api/plaid/create-link-token',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || 'Could not start bank connection.');
        setBusy(false);
        return;
      }

      setLinkToken(data.link_token);
    } catch {
      setMessage('Unable to connect to Plaid.');
    }

    setBusy(false);
  }

  const onSuccess: PlaidLinkOnSuccess = useCallback(
    async (publicToken, metadata) => {
      if (!session?.access_token) return;

      setBusy(true);
      setMessage('');

      try {
        const response = await fetch(
          '/api/plaid/exchange-public-token',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              public_token: publicToken,
              institution: metadata.institution?.name,
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          setMessage(data.error || 'Bank connection failed.');
        } else {
          setMessage('Bank connected successfully!');
          await refresh();
        }
      } catch {
        setMessage('Unable to finish bank connection.');
      } finally {
        setBusy(false);
        setLinkToken(null);
      }
    },
    [session, refresh]
  );

  const plaid = usePlaidLink({
    token: linkToken,
    onSuccess,
    onExit: () => setLinkToken(null),
  });

  useEffect(() => {
    if (linkToken && plaid.ready) {
      plaid.open();
    }
  }, [linkToken, plaid.ready, plaid.open]);

  const total = useMemo(
    () =>
      accounts.reduce(
        (sum, account) =>
          sum + (account.balances?.current || 0),
        0
      ),
    [accounts]
  );

  const spend = useMemo(
    () =>
      transactions
        .filter((tx) => tx.amount > 0)
        .reduce((sum, tx) => sum + tx.amount, 0),
    [transactions]
  );

  const income = useMemo(
    () =>
      transactions
        .filter((tx) => tx.amount < 0)
        .reduce((sum, tx) => sum + Math.abs(tx.amount), 0),
    [transactions]
  );

  const grouped = useMemo(() => {
    const categories = new Map<string, number>();

    transactions
      .filter((tx) => tx.amount > 0)
      .forEach((tx) => {
        const category = tx.category?.[0] || 'Other';

        categories.set(
          category,
          (categories.get(category) || 0) + tx.amount
        );
      });

    return [...categories.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [transactions]);

  const money = (amount: number) =>
    amount.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
    });

  async function signOut() {
    if (!supabase) return;

    await supabase.auth.signOut();

    setSession(null);
    setAccounts([]);
    setTransactions([]);
    setMessage('');
  }

  if (!session) {
    return (
      <main className="authshell">
        <div className="brand">
          <span className="mark">M</span> moneta
        </div>

        <section className="authcard">
          <span className="kicker">
            PERSONAL FINANCE · UNITED STATES
          </span>

          <h1>
            Your money,
            <br />
            <em>in focus.</em>
          </h1>

          <p className="muted">
            Manage your finances and securely connect your
            US bank through Plaid.
          </p>

          <div className="tabs">
            <button
              type="button"
              className={
                authMode === 'signup' ? 'active' : ''
              }
              onClick={() => setAuthMode('signup')}
            >
              Create account
            </button>

            <button
              type="button"
              className={
                authMode === 'signin' ? 'active' : ''
              }
              onClick={() => setAuthMode('signin')}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={auth}>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
                autoComplete={
                  authMode === 'signup'
                    ? 'new-password'
                    : 'current-password'
                }
              />
            </label>

            <button className="primary" disabled={busy}>
              {busy
                ? 'Please wait...'
                : authMode === 'signup'
                  ? 'Create secure account'
                  : 'Sign in'}
            </button>
          </form>

          {message && (
            <p className="message">{message}</p>
          )}

          <div className="security">
            🔒 Bank authentication happens through Plaid Link.
            Moneta never asks for your bank password or card CVV.
          </div>
        </section>

        <footer>MONETA · US BANK CONNECTIONS</footer>
      </main>
    );
  }

  return (
    <main className="app">
      <aside className="sidebar">
        <a className="brand" href="#">
          <span className="mark">M</span> moneta
        </a>

        <div className="sidegroup">
          <small>WORKSPACE</small>
          <a className="selected" href="#">
            ◫ Overview
          </a>
          <a href="#accounts">▣ Accounts</a>
          <a href="#transactions">↔ Transactions</a>
          <a href="#spending">◷ Spending</a>
        </div>

        <div className="sidebottom">
          <div className="user">
            <span className="avatar">
              {(session.user.email || 'U')
                .slice(0, 1)
                .toUpperCase()}
            </span>

            <div>
              <b>{session.user.email}</b>
              <small>Personal account</small>
            </div>
          </div>

          <button className="logout" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <section className="content">
        <header>
          <div>
            <span className="kicker">
              YOUR FINANCIAL OVERVIEW
            </span>
            <h1>Good to see you.</h1>
          </div>

          <button
            className="primary small"
            onClick={startLink}
            disabled={busy}
          >
            {busy ? 'Connecting...' : '+ Connect bank'}
          </button>
        </header>

        {message && (
          <div className="notice">{message}</div>
        )}

        <div className="metrics">
          <article>
            <span>Connected balance</span>
            <strong>{money(total)}</strong>
            <small>{accounts.length} linked accounts</small>
          </article>

          <article>
            <span>Money out · {period} days</span>
            <strong>{money(spend)}</strong>
            <small>Based on imported transactions</small>
          </article>

          <article>
            <span>Money in · {period} days</span>
            <strong>{money(income)}</strong>
            <small>Income and credits</small>
          </article>
        </div>

        <section className="panel" id="accounts">
          <div className="panelhead">
            <div>
              <h2>Connected accounts</h2>
              <p>
                Your linked checking, savings and credit accounts.
              </p>
            </div>

            <button className="ghost" onClick={startLink}>
              + Add account
            </button>
          </div>

          {accounts.length === 0 ? (
            <div className="empty">
              <div className="emptyicon">▣</div>
              <b>No accounts connected yet</b>
              <p>
                Connect a US bank to import balances
                and transactions.
              </p>

              <button
                className="primary"
                onClick={startLink}
              >
                Connect a bank securely
              </button>
            </div>
          ) : (
            <div className="accountlist">
              {accounts.map((account) => (
                <div
                  className="accountrow"
                  key={account.account_id}
                >
                  <span className="bankicon">▤</span>

                  <div className="accountinfo">
                    <b>{account.name}</b>
                    <small>
                      {account.type}
                      {account.subtype
                        ? ` · ${account.subtype}`
                        : ''}
                      {' ···· '}
                      {account.mask || '—'}
                    </small>
                  </div>

                  <strong>
                    {(account.balances?.current ?? 0).toLocaleString(
                      'en-US',
                      {
                        style: 'currency',
                        currency:
                          account.balances?.iso_currency_code ||
                          'USD',
                      }
                    )}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" id="transactions">
          <div className="panelhead">
            <div>
              <h2>Transactions</h2>
              <p>Latest bank activity imported via Plaid.</p>
            </div>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </div>

          {transactions.length === 0 ? (
            <div className="empty compact">
              <p>
                Transactions appear here after you connect
                an account and Plaid syncs your data.
              </p>
            </div>
          ) : (
            <div className="txlist">
              {transactions.map((tx) => (
                <div
                  className="txrow"
                  key={tx.transaction_id}
                >
                  <span className="txsymbol">
                    {tx.amount > 0 ? '↘' : '↗'}
                  </span>

                  <div className="txdesc">
                    <b>{tx.merchant_name || tx.name}</b>
                    <small>
                      {tx.date} ·{' '}
                      {tx.category?.join(' / ') ||
                        'Uncategorized'}
                    </small>
                  </div>

                  <strong
                    className={
                      tx.amount < 0 ? 'positive' : ''
                    }
                  >
                    {money(-tx.amount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" id="spending">
          <div className="panelhead">
            <div>
              <h2>Spending categories</h2>
              <p>
                Category totals from your imported transactions.
              </p>
            </div>
          </div>

          {grouped.length === 0 ? (
            <div className="empty compact">
              <p>
                Connect an account to see your spending breakdown.
              </p>
            </div>
          ) : (
            <div className="categories">
              {grouped.map(([name, value]) => (
                <div className="category" key={name}>
                  <div>
                    <b>{name}</b>
                    <span>{money(value)}</span>
                  </div>

                  <div className="track">
                    <i
                      style={{
                        width: `${
                          Math.min(
                            100,
                            (value /
                              Math.max(
                                ...grouped.map((g) => g[1])
                              )) *
                              100
                          )
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="footnote">
          Bank data is provided with your permission through Plaid.
          Balances and transactions may be delayed or subject to
          bank availability. Moneta is a budgeting dashboard,
          not a bank.
        </p>
      </section>
    </main>
  );
}
