import assetdemoMap from '../assets/demoMap.png';
import React, { useState, useRef, type ReactNode } from 'react';
import { Image, Linking, PanResponder, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  Art,
  Button,
  Field,
  Logo,
  Page,
  Pair,
  Row,
  S,
  T,
  Tool,
  ink,
  km,
  label,
  min,
  money,
  number,
  orange,
  stamp,
  day,
} from './ui/kit';
import { Icon } from './ui/Icon';
import { cityName } from './access';
import type { Job, Run, State } from './api/client';
export type Props = { state: State; screen: string; go: (s: string) => void; back: () => void; run: Run };
const audience = (j: Job) =>
  j.audience === 'DIRECT'
    ? 'The restaurant selected you'
    : j.audience === 'TEAM'
      ? 'Sent to the restaurant team'
      : 'Sent to nearby couriers';
const blue = '#1665DE';
const shadow = {
  shadowColor: '#162436',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.15,
  shadowRadius: 7,
  elevation: 4,
};
const coords = (j: Job) => ({
  expectedVersion: j.version,
  ...(j.assignmentId ? { assignmentId: j.assignmentId } : {}),
});
function MapSheet({
  children,
  job: j,
  back,
  state,
}: {
  children: ReactNode;
  job?: Job;
  back: () => void;
  state: State;
}) {
  const [offset, set] = useState({ x: 0, y: 0 }),
    [follow, focus] = useState(false);
  const start = useRef(offset);
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderGrant: () => {
      start.current = offset;
    },
    onPanResponderMove: (_, g) =>
      set({
        x: Math.min(65, Math.max(-65, start.current.x + g.dx)),
        y: Math.min(55, Math.max(-55, start.current.y + g.dy)),
      }),
  });
  const approach = j?.stage === 'TO_RESTAURANT' || j?.stage === 'RETURNING',
    assigned = !!j?.assignmentId;
  const atStop = assigned && j?.remainingM != null && j.remainingM <= 150;
  const path = approach ? 'M82 272 L168 253 L150 182' : 'M93 182 L160 166 L204 353 L266 339';
  const vehicle =
    state.profile.transport === 'BICYCLE' ? 'bicycle' : state.profile.transport === 'WALK' ? 'user' : 'delivery';
  return (
    <View style={S.full}>
      <View style={{ flex: 1, minHeight: 122, overflow: 'hidden', backgroundColor: '#F1F0EB' }} {...pan.panHandlers}>
        {state.simulate && __DEV__ ? (
          <View
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale: follow ? 1.35 : 1 }],
            }}
          >
            <Image
              source={assetdemoMap}
              style={{ position: 'absolute', width: '141%', height: '155%', left: '-20.5%', top: '-23%' }}
              resizeMode="stretch"
            />
            {j && (
              <>
                <Svg
                  width="100%"
                  height="100%"
                  viewBox="0 0 390 470"
                  preserveAspectRatio="none"
                  style={{ position: 'absolute' }}
                >
                  <Path d={path} stroke="white" strokeWidth={10} fill="none" />
                  <Path d={path} stroke={assigned ? blue : orange} strokeWidth={5} fill="none" />
                </Svg>
                <View
                  style={{
                    position: 'absolute',
                    left: approach ? '38%' : atStop ? '58%' : '24%',
                    top: atStop && !approach ? '72%' : '39%',
                    margin: -22,
                    ...shadow,
                  }}
                >
                  {assigned && !approach ? (
                    <View
                      style={[
                        S.grey,
                        { borderWidth: 3, borderColor: blue, borderRadius: 24, backgroundColor: 'white' },
                      ]}
                    >
                      <Icon name={vehicle} color={ink} />
                    </View>
                  ) : (
                    <Logo name={j.restaurant.name} url={j.restaurant.logo} />
                  )}
                </View>
                {!approach && (
                  <View
                    style={[
                      S.grey,
                      {
                        position: 'absolute',
                        left: '68%',
                        top: '72%',
                        margin: -22,
                        borderRadius: 24,
                        backgroundColor: ink,
                        borderWidth: 3,
                        borderColor: 'white',
                      },
                      shadow,
                    ]}
                  >
                    <Icon name="location" color="white" />
                  </View>
                )}
              </>
            )}
            {(!assigned || approach) && (
              <View
                style={{
                  position: 'absolute',
                  top: atStop ? '39%' : j ? '58%' : '53%',
                  left: atStop ? '28%' : j ? (approach ? '21%' : '14%') : '50%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 60,
                  height: 60,
                  margin: -30,
                  borderRadius: 40,
                  backgroundColor: j ? 'transparent' : '#1864DF26',
                }}
              >
                {assigned ? (
                  <View
                    style={[S.grey, { backgroundColor: 'white', borderRadius: 28, borderWidth: 3, borderColor: blue }]}
                  >
                    <Icon name={vehicle} color={ink} />
                  </View>
                ) : (
                  <View
                    style={{
                      width: 23,
                      height: 23,
                      borderColor: 'white',
                      borderWidth: 4,
                      borderRadius: 16,
                      backgroundColor: blue,
                    }}
                  />
                )}
              </View>
            )}
          </View>
        ) : (
          <View style={{ margin: 'auto' }}>
            <T dim>Map unavailable</T>
          </View>
        )}
        <View style={{ position: 'absolute', top: 24, left: 18, ...shadow }}>
          <Tool icon="back" name="Back" on={back} />
        </View>
        {state.simulate && __DEV__ && (
          <View style={{ position: 'absolute', right: 18, bottom: 40, ...shadow }}>
            <Tool
              icon={follow ? 'map' : 'location'}
              name={follow ? 'Route overview' : 'Recenter'}
              on={() => {
                set({ x: 0, y: 0 });
                focus(!follow);
              }}
            />
          </View>
        )}
      </View>
      <ScrollView
        style={{
          flexGrow: 0,
          maxHeight: '70%',
          marginTop: -22,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          backgroundColor: 'white',
        }}
        contentContainerStyle={{ padding: 20, paddingTop: 23, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}
function Offer({ j, go, run, state, back }: { j: Job; go: Props['go']; run: Run; state: State; back: () => void }) {
  const cash = j.method === 'CASH';
  return (
    <MapSheet state={state} job={j} back={back}>
      <View style={S.pair}>
        <T big>{money(j.fee)}</T>
        <T bold>≈ {min(j.approachSec + j.routeSec)}</T>
      </View>
      <T dim small>
        {number(j.orderId)} · {audience(j)}
        {j.expiresAt ? ' · ' + stamp(j.expiresAt).slice(-5) : ''}
      </T>
      <View style={S.rule} />
      <View style={S.row}>
        <Logo name={j.restaurant.name} url={j.restaurant.logo} />
        <View style={S.full}>
          <T bold>{j.restaurant.name}</T>
          <T small dim>
            {j.restaurant.address}
          </T>
        </View>
        <View>
          <T bold>{km(j.approachM)}</T>
          <T small dim>
            {min(j.approachSec)}
          </T>
        </View>
      </View>
      <View style={S.row}>
        <View style={S.grey}>
          <Icon name="location" color={ink} />
        </View>
        <View style={S.full}>
          <T bold>{j.area}</T>
          <T small dim>
            Approximate area
          </T>
        </View>
        <View>
          <T bold>{km(j.routeM)}</T>
          <T small dim>
            {min(j.routeSec)}
          </T>
        </View>
      </View>
      <View style={S.rule} />
      <View style={S.row}>
        <Icon name={cash ? 'cash' : 'card'} color={ink} />
        <View style={S.full}>
          <T bold>{cash ? 'Cash · ' + money(j.total) : 'Paid online'}</T>
          <T small dim>
            {cash ? money(j.food) + ' held on acceptance' : 'First courier to accept gets this order'}
          </T>
        </View>
      </View>
      <View style={S.row}>
        <Button flex={2} secondary on={() => run('/orders/' + j.orderId + '/decline', coords(j), 'home')}>
          {state.branch ? 'Decline' : 'Next offer'}
        </Button>
        <Button
          flex={3}
          on={() =>
            cash && j.food > state.profile.available
              ? go('low')
              : run('/orders/' + j.orderId + '/accept', coords(j), 'home')
          }
        >
          Accept
        </Button>
      </View>
    </MapSheet>
  );
}
export function Work(props: Props) {
  const { state, screen, go, run, back } = props;
  const { profile: p, offers, branch } = state;
  const today = state.history.filter((h) => h.kind === 'DELIVERED' && day(h.createdAt) === day(Date.now()));
  const transport = (
    <Row icon="bicycle" value={label(p.transport)} on={() => go('transport')}>
      Transport
    </Row>
  );
  const balance = (
    <>
      <Row icon="wallet" value={money(p.available)} on={() => go('wallet')}>
        Working balance
      </Row>
      {p.available === 0 && (
        <Button plain on={() => go('low')}>
          Prepaid only · How cash orders work
        </Button>
      )}
    </>
  );
  const start = <Button on={() => run('start')}>Start shift</Button>;
  const stop = () => run('/stop', {}, 'home');
  const area = <Pair value={km(state.radius) + ' radius'}>{cityName(p.city)}</Pair>;
  if (screen === 'work' && !p.shiftAt)
    return (
      <MapSheet state={state} back={() => go('orders')}>
        <T title>Independent mode</T>
        {area}
        <View>
          {transport}
          {balance}
        </View>
        {start}
      </MapSheet>
    );
  if (screen === 'offerClosed' || screen.startsWith('offer/') || (screen === 'work' && p.shiftAt && offers.length)) {
    const j = screen === 'work' ? offers[0] : offers.find((o) => o.orderId === screen.slice(6));
    return j ? (
      <Offer key={j.orderId} state={state} j={j} run={run} go={go} back={() => go(branch ? 'orders' : 'search')} />
    ) : (
      <Page title="Offer closed" back={back}>
        <Art id={9} />
        <T>This offer is no longer available.</T>
        <Button on={() => go('home')}>Continue</Button>
      </Page>
    );
  }
  if (screen === 'work' || screen === 'search')
    return (
      <MapSheet state={state} back={stop}>
        <T title>Finding orders</T>
        {area}
        <Pair value={label(p.transport)}>Transport</Pair>
        {!state.locationFresh ? (
          <Button secondary on={() => run('position')}>
            Refresh location
          </Button>
        ) : offers.length ? (
          <Button on={() => go('work')}>View offer</Button>
        ) : (
          <>
            <Art id={3} />
            <T dim center>
              No nearby orders yet. Still searching.
            </T>
          </>
        )}
        <Button secondary on={stop}>
          Stop searching
        </Button>
      </MapSheet>
    );
  const rows = offers.map((j) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => go('offer/' + j.orderId)}
      key={j.orderId}
      style={{ gap: 8, paddingVertical: 18, borderBottomWidth: 1, borderColor: '#DCE3E9' }}
    >
      <View style={S.pair}>
        <T title>{money(j.fee)}</T>
        <T bold>≈ {min(j.approachSec + j.routeSec)}</T>
      </View>
      <T bold>
        {number(j.orderId)} · {j.area}
      </T>
      <T bold={j.audience === 'DIRECT'} dim={j.audience !== 'DIRECT'}>
        {audience(j)}
      </T>
      <T small dim>
        {km(j.approachM)} + {km(j.routeM)} · {j.method === 'CASH' ? 'Cash' : 'Online'}
      </T>
    </Pressable>
  ));
  return (
    <Page
      title="Orders"
      right={
        <Pressable
          accessibilityRole="button"
          style={[S.grey, S.row, { paddingHorizontal: 12 }]}
          onPress={() => go('history')}
        >
          <Icon name="clock" color={ink} size={17} />
          <T small bold>
            History
          </T>
        </Pressable>
      }
      footer={
        branch ? (
          p.shiftAt ? (
            <Button secondary on={stop}>
              End shift
            </Button>
          ) : (
            start
          )
        ) : undefined
      }
    >
      {branch ? (
        <>
          <View style={[S.row, { paddingVertical: 12 }]}>
            <Logo name={branch.name} url={branch.logoUrl} />
            <View style={S.full}>
              <T title>{branch.name}</T>
              <T small dim>
                {branch.addressText}
              </T>
            </View>
          </View>
          <View style={S.rule} />
          {!p.shiftAt ? (
            <>
              <T dim>You’ll only receive orders from {branch.name}.</T>
              <View style={{ marginTop: 34 }}>
                {transport}
                {balance}
              </View>
            </>
          ) : !state.locationFresh ? (
            <Button secondary on={() => run('position')}>
              Refresh location
            </Button>
          ) : rows.length ? (
            <View>{rows}</View>
          ) : (
            <>
              <Art id={2} />
              <T center title>
                No orders yet
              </T>
              <T dim center>
                Your shift is active.
              </T>
            </>
          )}
        </>
      ) : (
        <>
          <T title>Today</T>
          <Pair value={today.length}>Deliveries</Pair>
          <Pair value={money(today.reduce((sum, h) => sum + h.detail.earnedUzs, 0))}>Earnings</Pair>
          <T title>Recent deliveries</T>
          {!state.history.some((h) => h.orderId) && (
            <>
              <Art id={4} />
              <T center dim>
                No deliveries yet
              </T>
            </>
          )}
          {state.history
            .filter((h) => h.orderId)
            .slice(0, 6)
            .map((h) => (
              <Row key={h.id} on={() => go('receipt/' + h.id)} value={money(h.detail.earnedUzs)}>
                {number(h.orderId)} · {h.detail.name}
              </Row>
            ))}
        </>
      )}
    </Page>
  );
}
export function Trip({ state, screen, run, go }: Props) {
  const j = state.trip!;
  const [code, C] = useState(''),
    [reason, R] = useState(''),
    [note, N] = useState('');
  const pickup = ['TO_RESTAURANT', 'AT_RESTAURANT'].includes(j.stage),
    returning = j.stage === 'RETURNING';
  const cash = j.method === 'CASH',
    dest = j.destination,
    near = j.remainingM != null && j.remainingM <= 150 && state.locationFresh;
  const summary = () => go('summary'),
    resume = () => go('home'),
    help = () => go('issue');
  const submit = (op: string, data = {}, next = 'home') =>
    run('/orders/' + j.orderId + '/' + op, { ...coords(j), ...data }, next);
  const name = pickup || returning ? j.restaurant.name : dest?.name;
  const heading = (
    <View style={S.row}>
      <T title>{number(j.orderId)}</T>
      <T bold>{name}</T>
    </View>
  );
  const payment = cash
    ? j.collectedAt
      ? money(j.total) + ' cash received'
      : 'Collect ' + money(j.total) + ' from customer'
    : 'Paid online · 0 UZS due';
  const templates: Record<string, string> = {
    ON_WAY: 'I’m on my way.',
    FIND_ENTRANCE: 'Please meet me at the entrance.',
    MEET_OUTSIDE: 'Can you come outside?',
    WAITING: 'I’m waiting for you.',
    COMING_DOWN: 'I’m coming down.',
    AT_GATE: 'I’m at the gate.',
  };
  const latest = j.messages?.at(-1);
  const [dialError, setDialError] = useState(false);
  const phone = (dest ? dest.phone : j.restaurant.phone)?.replace(/[\s()-]/g, '');
  const call =
    phone && /^\+?\d{7,15}$/.test(phone) ? (
      <>
        <Row
          icon="phone"
          on={() => {
            setDialError(false);
            void Linking.openURL('tel:' + phone).catch(() => setDialError(true));
          }}
        >
          {dest ? 'Call customer' : 'Call restaurant'}
        </Row>
        {dialError && (
          <T small dim>
            Couldn’t open a dialer. Dial {phone} on your phone.
          </T>
        )}
      </>
    ) : null;
  const contact = (
    <View>
      {call}
      {dest && (
        <Row icon="telegram" on={() => go('messages')}>
          {latest?.kind === 'FROM_CUSTOMER' ? 'Customer · ' + templates[latest.reason] : 'Message customer'}
        </Row>
      )}
    </View>
  );
  if (screen === 'messages' && dest)
    return (
      <Page title="Customer messages" back={resume}>
        {heading}
        <T dim>Quick replies don’t share your number. Direct calls use your phone’s caller ID.</T>
        {call}
        {j.messages?.map((m) => (
          <View key={m.id}>
            <T small dim>
              {m.kind === 'FROM_CUSTOMER' ? name : 'You'} · {stamp(m.createdAt)}
            </T>
            <T>{templates[m.reason]}</T>
          </View>
        ))}
        <T bold>Send a quick message</T>
        {['ON_WAY', 'FIND_ENTRANCE', 'MEET_OUTSIDE'].map((message) => (
          <Button
            key={message}
            secondary
            on={() => run('/orders/' + j.orderId + '/message', { assignmentId: j.assignmentId, message })}
          >
            {templates[message]}
          </Button>
        ))}
        <Button on={resume}>Back to delivery</Button>
      </Page>
    );
  if (screen === 'summary')
    return (
      <Page title="Active order" back={resume} footer={<Button on={resume}>Resume route</Button>}>
        {heading}
        <T>
          {label(j.stage)} · {km(j.remainingM)}
        </T>
        <T>{j.restaurant.name}</T>
        <T>{payment}</T>
        <Pair value={money(j.hold === 'HELD' ? j.food : 0)}>On hold</Pair>
        {contact}
        <Row icon="help" on={help}>
          Help
        </Row>
        {pickup && (
          <Row icon="close" on={() => go('release')}>
            Release delivery
          </Row>
        )}
        <Row icon="clock" on={() => run('/finish', { enabled: !state.profile.finishShift })}>
          {state.profile.finishShift ? 'Undo end after delivery' : 'End shift after delivery'}
        </Row>
      </Page>
    );
  if (screen === 'release' || (screen === 'issue' && !j.issue)) {
    const release = screen === 'release';
    const choices: Record<string, string> = pickup
      ? {
          TRANSPORT: 'Transport problem',
          UNREACHABLE: 'Can’t reach the restaurant',
          NOT_READY: 'Food unavailable',
          CODE: 'Pickup code problem',
          GPS: 'Location problem',
          OTHER: 'Other',
        }
      : {
          UNREACHABLE: 'Customer unreachable',
          ADDRESS: 'Incorrect address',
          DAMAGED: 'Damaged food',
          UNSAFE: 'Unsafe handoff',
          CODE: 'Customer code unavailable',
          PAYMENT: 'Payment refused or disputed',
          GPS: 'Location problem',
          OTHER: 'Other',
        };
    return (
      <Page
        title={release ? 'Release delivery' : 'Delivery issue'}
        back={resume}
        footer={
          <>
            {reason && (
              <Button
                danger={release}
                disabled={reason === 'OTHER' && !note.trim()}
                on={() => submit(release ? 'release' : 'issues', { reason, note })}
              >
                {release ? 'Confirm release' : 'Submit issue'}
              </Button>
            )}
            <Button secondary on={resume}>
              Return to order
            </Button>
          </>
        }
      >
        {heading}
        <T dim>
          {release
            ? 'The restaurant will be notified and any hold will be released.'
            : 'Keep the package with you. Choose a reason.'}
        </T>
        <View>
          {Object.entries(choices).map(([k, v]) => (
            <Row key={k} icon={reason === k ? 'check' : 'alert'} on={() => R(k)}>
              {v}
            </Row>
          ))}
        </View>
        {reason && <Field title="Note" value={note} onChangeText={N} maxLength={500} />}
      </Page>
    );
  }
  if ((j.issue && !returning) || (screen === 'issue' && j.issue))
    return (
      <Page title="Issue under review" back={summary} footer={<Button on={() => run('refresh')}>Check status</Button>}>
        {heading}
        <Pair value={number(j.issue!.id)}>Case</Pair>
        <T>{label(j.issue!.reason)}</T>
        <T dim>{stamp(j.issue!.updatedAt)}</T>
        <T>{payment}</T>
        <T>Keep the package until the branch confirms the next step.</T>
        {contact}
        {pickup && (
          <Button secondary on={() => go('release')}>
            Release delivery
          </Button>
        )}
        <Button plain on={() => go('support')}>
          Contact support
        </Button>
      </Page>
    );
  if (j.stage === 'AT_CUSTOMER' && cash && !j.collectedAt)
    return (
      <Page
        title="Collect cash"
        back={summary}
        footer={
          <>
            <Button on={() => submit('cash')}>Confirm cash received</Button>
            <Button secondary on={help}>
              Payment problem
            </Button>
          </>
        }
      >
        {heading}
        <View style={S.rule} />
        <T dim>Collect from customer</T>
        <T big>{money(j.total)}</T>
        <Pair value={money(j.food)}>Food</Pair>
        <Pair value={money(j.fee)}>Delivery</Pair>
        <View style={S.rule} />
        <T dim>Count the full amount before confirming.</T>
        {contact}
      </Page>
    );
  if (j.stage === 'AT_RESTAURANT' || j.stage === 'AT_CUSTOMER')
    return (
      <Page
        title={pickup ? 'Restaurant pickup code' : 'Customer code'}
        back={summary}
        footer={
          <>
            <Button plain on={help}>
              {pickup ? 'Report an issue' : 'Problem with the code?'}
            </Button>
            <Button
              disabled={code.length !== 4}
              on={() => {
                void submit(pickup ? 'pickup' : 'deliver', { code }, pickup ? 'home' : 'delivered');
                C('');
              }}
            >
              {pickup ? 'Confirm pickup' : 'Confirm delivery'}
            </Button>
          </>
        }
      >
        {heading}
        <T>{pickup ? 'Check the package number.' : payment}</T>
        {contact}
        <T dim>
          {pickup ? 'Ask staff for the 4-digit pickup code.' : 'Ask the customer for the 4-digit code in their app.'}
        </T>
        <View style={S.row}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[
                S.grey,
                S.full,
                { height: 62, borderColor: i === code.length ? orange : '#DBE2E8', borderWidth: 1 },
              ]}
            >
              <T title>{code[i] ? '•' : ''}</T>
            </View>
          ))}
          <TextInput
            accessibilityLabel="Four digit code"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            value={code}
            onChangeText={(v) => C(v.replace(/\D/g, ''))}
            style={{ position: 'absolute', inset: 0, opacity: 0.02 }}
          />
        </View>
      </Page>
    );
  return (
    <MapSheet job={j} state={state} back={summary}>
      <View style={S.row}>
        <View style={[S.grey, { backgroundColor: blue }]}>
          <Icon name="arrow" color="white" />
        </View>
        <View style={S.full}>
          <T bold>{returning ? 'Return to restaurant' : pickup ? 'Go to the restaurant' : 'Go to the customer'}</T>
          <Pair value={j.etaSec !== null ? '≈ ' + min(j.etaSec) : 'GPS unavailable'}>{km(j.remainingM)}</Pair>
        </View>
      </View>
      <View style={S.rule} />
      <T title>{dest?.addressText ?? j.restaurant.name}</T>
      <T>
        {dest
          ? [
              dest.entrance && 'Entrance ' + dest.entrance,
              dest.floor && 'Floor ' + dest.floor,
              dest.apartment && 'Apt ' + dest.apartment,
            ]
              .filter(Boolean)
              .join(' · ')
          : j.restaurant.address}
      </T>
      {contact}
      {dest?.comment && (
        <T dim small>
          {dest.comment}
        </T>
      )}
      <View style={S.pair}>
        <T bold>
          {number(j.orderId)} · {name}
        </T>
        <Tool
          icon="map"
          name="Open external map"
          on={() =>
            Linking.openURL(
              'https://yandex.com/maps/?pt=' +
                (dest ?? j.restaurant).longitude +
                ',' +
                (dest ?? j.restaurant).latitude +
                '&z=17',
            )
          }
        />
      </View>
      <View style={S.rule} />
      <T bold>{returning ? 'Confirm the return with staff' : pickup ? 'Pick up at the counter' : payment}</T>
      {!state.locationFresh && (
        <Button secondary on={() => run('position')}>
          Refresh location
        </Button>
      )}
      {!near && (
        <T small dim>
          Available when you’re near the address
        </T>
      )}
      <View style={S.row}>
        <Button flex={1} secondary on={help}>
          Help
        </Button>
        <Button flex={2} disabled={!near || j.returnPresent} on={() => submit('arrive')}>
          {j.returnPresent
            ? 'Waiting for staff'
            : returning
              ? 'At return counter'
              : pickup
                ? 'I’m at the restaurant'
                : 'I’ve arrived'}
        </Button>
      </View>
    </MapSheet>
  );
}
