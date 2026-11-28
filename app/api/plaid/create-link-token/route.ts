
import { NextResponse } from 'next/server';
import { Products } from 'plaid';
import { plaid, requireUser } from '@/lib/server';

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);

    const response = await plaid.linkTokenCreate({
      user: {
        client_user_id: user.id,
      },
      client_name: 'Moneta',
      products: [Products.Transactions],
      country_codes: ['US'],
      language: 'en',
      transactions: {
        days_requested: 90,
      },
    });

    return NextResponse.json({
      link_token: response.data.link_token,
    });
  } catch (e: any) {
    console.error(
      'create link token:',
      e?.response?.data || e?.message
    );

    return NextResponse.json(
      {
        error: 'Unable to create bank connection. Check Plaid credentials.',
      },
      { status: 500 }
    );
  }
}
