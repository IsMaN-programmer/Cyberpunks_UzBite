import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { Art, Button, Field, Page, Pair, Row, S, T, day, label, money, number, stamp, km } from './ui/kit';
import type { Props } from './Work';
import { cityName, photo } from './access';

export function Account({ state, screen, back, run, go }: Props) {
  const { user, profile: p, branch, ledger, cases } = state;
  const [amount, A] = useState(''),
    [text, X] = useState(''),
    [avatar, V] = useState<string | null | undefined>(),
    [feedback, M] = useState(''),
    [filter, F] = useState('All'),
    [dateFilter, D] = useState(''),
    [verify, K] = useState(false);
  const history = state.history.filter((h) => h.orderId),
    today = history.filter((h) => day(h.createdAt) === day(Date.now())),
    sum = (list: typeof history) => list.reduce((v, h) => v + h.detail.earnedUzs, 0);
  const txs = (list: typeof ledger) =>
    list.map((t) => (
      <Row
        key={t.reference}
        on={() => go('tx/' + t.reference)}
        value={
          (t.status === 'CONFIRMED' && ['TOP_UP', 'PAYOUT', 'RELEASE', 'OPENING'].includes(t.kind)
            ? '+'
            : ['PENDING', 'CONFIRMED'].includes(t.status) && ['HOLD', 'WITHDRAW'].includes(t.kind)
              ? '−'
              : '') + money(t.amount)
        }
      >
        {label(t.kind)} · {label(t.status)}
        {'\n'}
        {stamp(t.createdAt)}
      </Row>
    ));
  const account = (
    <Row icon="card" on={() => go('bank')}>
      Bank account
    </Row>
  );
  if (screen === 'low')
    return (
      <Page title="Working balance" back={back}>
        <Art id={5} />
        <T title>Cash orders need a hold</T>
        <Pair value={money(p.available)}>Available now</Pair>
        <Pair value={money(p.held)}>Already held</Pair>
        <T>Cash orders appear when your available balance covers the food subtotal. Prepaid orders need no hold.</T>
        <Button
          on={() => {
            A('');
            go('topup');
          }}
        >
          Top up
        </Button>
        <Button secondary on={back}>
          Go back
        </Button>
      </Page>
    );
  if (screen === 'wallet')
    return (
      <Page title="Wallet">
        <T dim>Available working balance</T>
        <T big>{money(p.available)}</T>
        <View style={S.row}>
          <Button
            flex={1}
            secondary
            on={() => {
              A('');
              go('withdraw');
            }}
          >
            Withdraw
          </Button>
          <Button
            flex={1}
            on={() => {
              A('');
              go('topup');
            }}
          >
            Top up
          </Button>
        </View>
        <Row icon="wallet" value={money(p.held)} on={() => go('low')}>
          On hold
        </Row>
        <Pair value={money(p.available)}>Available to withdraw</Pair>
        <Pair value={money(p.pending)}>Pending credits</Pair>
        <View style={S.rule} />
        <View style={S.pair}>
          <T title>Today</T>
          <T bold>{money(sum(today))}</T>
        </View>
        <Pair value={money(sum(today.filter((h) => h.detail.method === 'CASH')))}>Cash earnings</Pair>
        <Pair value={money(sum(today.filter((h) => h.detail.method === 'CARD')))}>Digital earnings</Pair>
        <View>
          {account}
          <Row
            icon="receipt"
            on={() => {
              F('All');
              go('transactions');
            }}
          >
            Transactions
          </Row>
        </View>
        {!ledger.length && <Art id={5} />}
      </Page>
    );
  if (screen === 'bank' || screen === 'remove')
    return (
      <Page title="Bank account" back={back}>
        <T>{state.simulate ? 'Development simulator · no funds move' : 'Payment providers are unavailable.'}</T>
        <T title>{p.destination ? 'Test destination •••• 0042' : 'No verified destination'}</T>
        {state.simulate && (
          <Button
            danger={screen === 'remove'}
            on={() =>
              p.destination && screen !== 'remove'
                ? go('remove')
                : run('/destination', { enabled: !p.destination }, 'wallet')
            }
          >
            {screen === 'remove' ? 'Confirm removal' : p.destination ? 'Remove account' : 'Verify test destination'}
          </Button>
        )}
      </Page>
    );
  if (['topup', 'withdraw', 'reviewTop', 'reviewOut'].includes(screen)) {
    const out = ['withdraw', 'reviewOut'].includes(screen),
      review = screen.startsWith('review'),
      n = Number(amount);
    return (
      <Page
        title={out ? 'Withdraw' : 'Top up'}
        back={back}
        footer={
          <Button
            disabled={!state.simulate || !p.destination || n < 1000 || n > 10000000 || (out && n > p.available)}
            on={() =>
              review
                ? run('/transfer', { kind: out ? 'WITHDRAW' : 'TOP_UP', amount: n }, undefined, (r) =>
                    go('tx/' + r.reference),
                  )
                : go(out ? 'reviewOut' : 'reviewTop')
            }
          >
            {review ? 'Confirm' : 'Review'}
          </Button>
        }
      >
        <T dim>{state.simulate ? 'Development simulator · No real transfer' : 'Provider unavailable'}</T>
        {p.destination ? <T>Test destination •••• 0042</T> : account}
        {review ? (
          <T big>{money(n)}</T>
        ) : (
          <>
            <Field
              title="Amount in UZS"
              keyboardType="number-pad"
              value={amount}
              onChangeText={(v) => A(v.replace(/\D/g, ''))}
            />
            <View style={S.row}>
              {[20000, 50000, out ? p.available : 100000].map((v, i) => (
                <Button key={i} flex={1} secondary on={() => A(String(v))}>
                  {out && i === 2 ? 'Max' : v.toLocaleString('en-US')}
                </Button>
              ))}
            </View>
          </>
        )}
        <T small dim>
          1,000 to 10,000,000 UZS · No simulator fee
        </T>
        <Pair value={money(p.available)}>Available</Pair>
        <Pair value={money(p.available + (out ? -n : n))}>After confirmation</Pair>
        {out && p.available < n && <T color="#AB3327">Amount exceeds available funds.</T>}
      </Page>
    );
  }
  if (screen.startsWith('tx/')) {
    const t = ledger.find((x) => x.reference === screen.slice(3));
    if (!t) return <Page title="Transaction unavailable" back={back} />;
    return (
      <Page title={label(t.kind)} back={back}>
        <T big>{money(t.amount)}</T>
        <T>{label(t.status)}</T>
        <T dim>{stamp(t.createdAt)}</T>
        <T small>{t.reference}</T>
        {t.orderId && <Pair value={number(t.orderId)}>Order</Pair>}
        {state.simulate && ['WITHDRAW', 'TOP_UP', 'PAYOUT'].includes(t.kind) && (
          <>
            <T bold>Development simulator</T>
            {(t.status === 'PENDING'
              ? ['CONFIRMED', 'FAILED', 'CANCELLED']
              : t.status === 'CONFIRMED'
                ? ['REVERSED']
                : t.kind === 'PAYOUT' && ['FAILED', 'CANCELLED'].includes(t.status)
                  ? ['CONFIRMED']
                  : []
            ).map((status) => (
              <Button key={status} secondary on={() => run('/simulate', { reference: t.reference, status })}>
                {label(status)}
              </Button>
            ))}
          </>
        )}
        <Button on={() => go('wallet')}>Wallet</Button>
      </Page>
    );
  }
  if (screen === 'history' || screen === 'transactions') {
    const orders = screen === 'history',
      options = ['All', ...new Set((orders ? history : ledger).map((x) => x.kind))];
    const filtered = (orders ? history : ledger).filter(
      (x) => (filter === 'All' || x.kind === filter) && day(x.createdAt).includes(dateFilter),
    );
    return (
      <Page title={orders ? 'Order history' : 'Transactions'} back={back}>
        <Row icon="clock" on={() => F(options[(options.indexOf(filter) + 1) % options.length]!)}>
          {filter === 'All' ? 'All ' + (orders ? 'orders' : 'transactions') : label(filter)}
        </Row>
        <Field title="Filter date" placeholder="YYYY-MM-DD" value={dateFilter} onChangeText={D} />
        {(filter !== 'All' || dateFilter) && (
          <Button
            plain
            on={() => {
              F('All');
              D('');
            }}
          >
            Clear filters
          </Button>
        )}
        {!filtered.length && (
          <>
            <Art id={orders ? 4 : 5} />
            <T dim center>
              No matching records
            </T>
          </>
        )}
        {[...new Set(filtered.map((x) => day(x.createdAt)))].map((d) => (
          <View key={d}>
            <T title>{d === day(Date.now()) ? 'Today' : d}</T>
            {orders
              ? history
                  .filter((x) => filtered.includes(x) && day(x.createdAt) === d)
                  .map((h) => (
                    <Row key={h.id} on={() => go('receipt/' + h.id)} value={money(h.detail.earnedUzs)}>
                      {h.detail.name} · {number(h.orderId)}
                      {'\n'}
                      {label(h.kind)} · {stamp(h.createdAt).slice(-5)}
                    </Row>
                  ))
              : txs(ledger.filter((x) => filtered.includes(x) && day(x.createdAt) === d))}
          </View>
        ))}
      </Page>
    );
  }
  if (screen === 'shift') {
    const start = state.history.find((h) => h.kind === 'SHIFT_STARTED')?.createdAt;
    const list = history.filter((h) => (start ? h.createdAt >= start : day(h.createdAt) === day(Date.now())));
    return (
      <Page title="Shift summary" footer={<Button on={() => go('home')}>Done</Button>}>
        <T dim>
          {start ? stamp(start) : 'Today'} – {stamp(p.endAt ?? new Date().toISOString())}
        </T>
        <Pair value={list.filter((h) => h.kind === 'DELIVERED').length}>Delivered</Pair>
        <Pair value={money(sum(list.filter((h) => h.detail.method === 'CASH')))}>Cash earnings</Pair>
        <Pair value={money(sum(list.filter((h) => h.detail.method === 'CARD')))}>Digital earnings</Pair>
        <Pair value={money(p.pending)}>Pending in wallet</Pair>
        <Row icon="clock" on={() => go('history')}>
          History
        </Row>
      </Page>
    );
  }
  if (screen.startsWith('receipt/') || screen === 'delivered') {
    const h = screen === 'delivered' ? history[0] : history.find((x) => x.id === screen.slice(8));
    if (!h) return <Page title="Order history" back={back} />;
    const d = h.detail,
      cash = d.method === 'CASH',
      done = h.kind === 'DELIVERED',
      entry = ledger.find(
        (t) => t.orderId === h.orderId && t.kind === (done ? (cash ? 'APPLY' : 'PAYOUT') : 'RELEASE'),
      );
    return (
      <Page
        title={label(h.kind)}
        back={screen === 'delivered' ? undefined : back}
        footer={
          screen === 'delivered' ? (
            <>
              <Button on={() => go(p.shiftAt ? 'home' : 'shift')}>
                {!p.shiftAt ? 'Shift summary' : branch ? 'Back to orders' : 'Continue searching'}
              </Button>
              {p.shiftAt && (
                <Button secondary on={() => run('/stop', {}, 'shift')}>
                  End shift
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        <T big center>
          {money(d.earnedUzs)}
        </T>
        <T center dim>
          Delivery earnings
        </T>
        <Pair value={number(h.orderId)}>{d.name}</Pair>
        <T dim>
          {stamp(h.createdAt)} · {km(d.routeM)} · {label(d.transport)}
        </T>
        <View style={S.rule} />
        {h.reason && <Pair value={label(h.reason)}>Reason</Pair>}
        <Pair value={money(cash && done ? d.total : 0)}>Cash collected</Pair>
        <Pair value={money(cash && done ? d.food : 0)}>Hold applied to restaurant</Pair>
        <Pair value={money(!cash && entry?.status === 'CONFIRMED' ? d.earnedUzs : 0)}>Wallet credit</Pair>
        {entry && <Pair value={label(entry.status)}>Settlement</Pair>}
        <Pair value="0 UZS">Commission</Pair>
        <Pair value={money(sum(today))}>Earned today</Pair>
        <Pair value={money(p.available)}>Available balance</Pair>
        {entry && (
          <Button plain on={() => go('tx/' + entry.reference)}>
            View transaction
          </Button>
        )}
      </Page>
    );
  }
  if (screen === 'profile')
    return (
      <Page title="Profile">
        {p.photo && (
          <Image
            source={{ uri: p.photo }}
            accessibilityLabel="Profile photo"
            style={{ height: 72, width: 72, borderRadius: 36 }}
          />
        )}
        <Row on={() => go('personal')}>
          {user.name}
          {'\n'}
          {user.phone?.replace(/.(?=.{4})/g, '•')}
        </Row>
        <View>
          <Row icon="restaurant" value={branch?.name ?? 'Independent'} on={() => go(branch ? 'leave' : 'invite')}>
            {branch ? 'Restaurant' : 'Join a restaurant'}
          </Row>
          <Row icon="location" value={cityName(p.city)} on={branch ? undefined : () => go('city')}>
            Work area
          </Row>
          <Row icon="bicycle" value={label(p.transport)} on={() => go('transport')}>
            Transport
          </Row>
          <Row icon="shield" value={state.quickStart ? 'Demo' : 'Verified'}>
            Identity
          </Row>
          <Row icon="help" on={() => go('support')}>
            Help and privacy
          </Row>
          <Row icon="logout" on={() => go('logout')}>
            Sign out
          </Row>
        </View>
      </Page>
    );
  if (screen === 'personal') {
    const uri = avatar === undefined ? p.photo : avatar;
    return (
      <Page title="Personal information" back={back}>
        <T title>{user.name}</T>
        {uri && <Image source={{ uri }} style={{ width: 104, height: 104, borderRadius: 55 }} />}
        <T>
          {user.email} · {user.phone}
        </T>
        <Row
          icon="image"
          on={() =>
            void photo(false)
              .then((x) => {
                if (x) V(x);
              })
              .catch((e) => M(e.message))
          }
        >
          Choose public photo
        </Row>
        <Row
          icon="camera"
          on={() =>
            void photo(true)
              .then((x) => {
                if (x) V(x);
              })
              .catch((e) => M(e.message))
          }
        >
          Take photo
        </Row>
        {uri && <Row on={() => V(null)}>Remove photo</Row>}
        {avatar !== undefined && <Button on={() => run('/avatar', { photo: avatar }, 'profile')}>Save photo</Button>}
        <Field title={verify ? 'Verification token' : 'New email or +998 phone'} value={text} onChangeText={X} />
        <Button
          secondary
          on={() =>
            verify
              ? run('/verify', { token: text }, 'profile')
              : run('/contact', { value: text }, undefined, () => {
                  K(true);
                  X('');
                })
          }
        >
          {verify ? 'Verify change' : 'Send verification'}
        </Button>
        <T dim>{feedback || 'Contact support to correct your verified name.'}</T>
      </Page>
    );
  }
  if (screen === 'leave' || screen === 'confirmLeave')
    return (
      <Page
        title={'Leave ' + branch?.name + '?'}
        back={back}
        footer={
          <>
            <Button
              danger
              on={() =>
                screen === 'leave'
                  ? go('confirmLeave')
                  : run('/leave', { branchId: branch?.id, confirmed: true }, 'home')
              }
            >
              {screen === 'leave' ? 'Continue' : 'Yes, leave restaurant'}
            </Button>
            <Button secondary on={() => go('profile')}>
              Stay with restaurant
            </Button>
          </>
        }
      >
        <T>
          {screen === 'leave'
            ? 'You will stop receiving private offers and work independently.'
            : 'The restaurant will be notified. You will need a new invitation to rejoin.'}
        </T>
      </Page>
    );
  if (screen === 'logout')
    return (
      <Page title="Sign out?" back={back}>
        <T>Your idle shift will end.</T>
        <Button on={() => run('/logout', {}, 'login')}>Sign out</Button>
      </Page>
    );
  return (
    <Page title="Help and privacy" back={back}>
      <T dim>
        Your identity documents are private. Location is shared during active deliveries. Direct calls open your phone’s
        dialer and may show your number to the recipient.
      </T>
      <Field title="Request support" multiline value={text} onChangeText={X} />
      <Button
        disabled={text.trim().length < 4}
        on={() =>
          run('/support', { note: text }, undefined, (r) => {
            M('Request recorded · ' + r.reference);
            X('');
          })
        }
      >
        Submit request
      </Button>
      <T>{feedback}</T>
      <T title>Delivery cases</T>
      {cases.length ? (
        cases.map((c) => (
          <View key={c.id}>
            <T>
              {number(c.orderId)} · {label(c.reason)}
            </T>
            <T dim>
              {label(c.outcome ?? 'OPEN')} · {stamp(c.updatedAt)}
            </T>
            <T small>{c.id}</T>
          </View>
        ))
      ) : (
        <T dim>No cases</T>
      )}
    </Page>
  );
}
