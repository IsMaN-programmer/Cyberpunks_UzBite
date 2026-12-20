import assetMontserrat from '../assets/Montserrat.ttf';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFonts } from 'expo-font';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import * as Location from 'expo-location';
import { randomUUID } from 'expo-crypto';
import { io } from 'socket.io-client';
import axios from 'axios';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { loadTokens, storeTokens } from './api/tokens';
import { api, origin, type Run, type State } from './api/client';
import { Access } from './access';
import { Account } from './Account';
import { Trip, Work } from './Work';
import { Art, Brand, Button, Page, S, T, ink, money, muted, orange } from './ui/kit';
import { Icon, type IconName } from './ui/Icon';
const query = new QueryClient();
const access = [
  'login',
  'register',
  'sent',
  'recover',
  'reset',
  'identity',
  'camera',
  'mode',
  'invite',
  'city',
  'transport',
  'permissions',
  'review',
];
const tabs: Record<string, IconName> = { work: 'map', orders: 'orders', wallet: 'wallet', profile: 'user' };
const preview =
  __DEV__ &&
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  !new URLSearchParams(window.location.search).has('gps');
function home(s: State) {
  const p = s.profile;
  if (s.trip) return 'trip';
  if (p.review === 'SETUP')
    return !s.evidence && !s.demoIdentity ? 'identity' : !p.city ? 'mode' : !p.transport ? 'transport' : 'permissions';
  if (p.review !== 'APPROVED') return 'review';
  return s.branch ? 'orders' : 'work';
}
function Session() {
  const [auth, setAuth] = useState<boolean>(),
    [path, setPath] = useState(['home']),
    [error, alert] = useState(''),
    [busy, lock] = useState(false),
    [offline, disconnect] = useState(false);
  const mounted = useRef(true),
    pending = useRef(false),
    retry = useRef<{ signature: string; key: string } | null>(null);
  const { width, height } = useWindowDimensions();
  const [fonts, fontError] = useFonts({ Body: Manrope_600SemiBold, Bold: Manrope_700Bold, Heading: assetMontserrat });
  const {
    data: state,
    refetch,
    error: fetchError,
  } = useQuery({
    queryKey: ['state'],
    queryFn: () => api<State>('/state'),
    enabled: auth === true,
    retry: false,
    refetchInterval: offline ? 9000 : 12000,
    refetchOnReconnect: true,
  });
  const clear = useCallback(() => {
    void storeTokens(null);
    setAuth(false);
    query.removeQueries({ queryKey: ['state'] });
    setPath(['login']);
    retry.current = null;
  }, []);
  useEffect(() => {
    mounted.current = true;
    void loadTokens().then((t) => {
      setAuth(Boolean(t));
      if (!t) setPath(['login']);
    });
    return () => {
      mounted.current = false;
    };
  }, []);
  const requested = path.at(-1) ?? 'home';
  let screen = requested === 'home' ? (state ? home(state) : 'login') : requested;
  if (state?.trip && !['issue', 'release', 'summary', 'support', 'messages'].includes(screen)) screen = 'trip';
  if (state && !state.trip && ['issue', 'release', 'summary', 'trip', 'messages'].includes(screen))
    screen = home(state);
  if (state && !state.trip && state.profile.review !== 'APPROVED' && !access.includes(screen) && screen !== 'support')
    screen = home(state);
  const go = (s: string) => {
    alert('');
    if (state?.profile.shiftAt && ['city', 'transport', 'invite', 'leave'].includes(s))
      return alert('End your shift first.');
    if (s.startsWith('tx/') && (screen === 'reviewTop' || screen === 'reviewOut')) {
      setPath(['wallet', s]);
      return;
    }
    setPath((old) =>
      s in tabs || ['login', 'home', 'delivered', 'shift'].includes(s) ? [s] : old.at(-1) === s ? old : [...old, s],
    );
  };
  const back = () => {
    alert('');
    setPath((x) => (x.length > 1 ? x.slice(0, -1) : ['home']));
  };
  const simulation = preview && !!state?.simulate;
  const mockPoint = useRef({ lat: 41.3172, lng: 69.28 });
  useEffect(() => {
    if (state?.profile.shiftAt && state.profile.lat != null)
      mockPoint.current = { lat: state.profile.lat, lng: state.profile.lng };
    else mockPoint.current = { lat: 41.3172, lng: 69.28 };
  }, [state?.profile.shiftAt]);
  const gps = useCallback(async () => {
    if (simulation) return { ...mockPoint.current, accuracy: 8, observedAt: new Date().toISOString() };
    if (!(await Location.requestForegroundPermissionsAsync()).granted)
      throw Error('Location denied. Allow location and retry.');
    const f = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return {
      lat: f.coords.latitude,
      lng: f.coords.longitude,
      accuracy: f.coords.accuracy ?? 999,
      observedAt: new Date(f.timestamp).toISOString(),
    };
  }, [simulation]);
  const run: Run = async (path, body = {}, next, done) => {
    if (pending.current) return;
    pending.current = true;
    lock(true);
    alert('');
    try {
      if (path === 'refresh') {
        const result = await refetch();
        if (result.error) throw result.error;
        return;
      }
      if (path === 'start' || path === 'position') {
        body = await gps();
        path = '/' + path;
      }
      const signature = path + JSON.stringify(body);
      const key = retry.current?.signature === signature ? retry.current.key : randomUUID();
      retry.current = { signature, key };
      const result = await api(path, body, key);
      retry.current = null;
      if (path === '/logout') {
        clear();
        return;
      }
      if (path === '/auth/login' || path === '/auth/register') setAuth(true);
      if (!path.startsWith('/auth/')) await refetch();
      if (next) go(next);
      done?.(result);
    } catch (e) {
      if (axios.isAxiosError(e)) {
        const detail = e.response?.data?.error;
        if (e.response && e.response.status < 500) retry.current = null;
        if (e.response?.status === 401 && !path.startsWith('/auth/')) clear();
        else if (auth) {
          await refetch();
          if (path.endsWith('/accept') && detail?.code === 'LOW_BALANCE') return go('low');
          if (path.endsWith('/accept') && ['STALE_VERSION', 'OFFER_CLOSED'].includes(detail?.code))
            return go('offerClosed');
        }
        alert(
          !e.response
            ? 'Connection lost. Check the latest status before retrying.'
            : detail?.code === 'VALIDATION'
              ? 'Check the information you entered.'
              : detail?.code === 'CONFLICT' && path === '/auth/register'
                ? 'This account already exists. Sign in or recover your password.'
                : (detail?.message ?? 'Request failed. Please retry.'),
        );
      } else alert(e instanceof Error ? e.message : 'Please retry.');
    } finally {
      pending.current = false;
      lock(false);
    }
  };
  useEffect(() => {
    if (fetchError && axios.isAxiosError(fetchError) && fetchError.response?.status === 401) clear();
  }, [fetchError, clear]);
  useEffect(() => {
    if (!auth) return;
    const socket = io(process.env.EXPO_PUBLIC_SOCKET_URL ?? origin, {
      auth: (cb) => {
        void loadTokens().then((t) => cb({ courierToken: t?.accessToken }));
      },
      transports: ['websocket'],
    });
    const refresh = () => {
      void refetch();
    };
    socket.on('connect', () => {
      disconnect(false);
      refresh();
    });
    socket.on('courier:sync', refresh);
    socket.on('orders:sync', refresh);
    socket.on('disconnect', (reason) => {
      disconnect(true);
      if (reason === 'io server disconnect') void refetch().then(() => socket.connect());
    });
    socket.on('connect_error', () => disconnect(true));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        refresh();
        socket.connect();
      }
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      sub.remove();
    };
  }, [auth, refetch]);
  useEffect(() => {
    if (!state?.profile.shiftAt) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active' || pending.current) return;
      void gps()
        .then((f) => api('/position', f))
        .catch(() => {
          if (mounted.current) alert('Location unavailable. Check GPS and retry.');
        });
    }, 30000);
    return () => clearInterval(timer);
  }, [state?.profile.shiftAt, gps]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (screen === 'trip') go('summary');
      else if (screen === 'work' && state?.profile.shiftAt) go('search');
      else if (screen === 'search') void run('/stop', {}, 'home');
      else if (screen === 'work') go('orders');
      else if (path.length > 1) back();
      else return false;
      return true;
    });
    return () => sub.remove();
  });
  const select = state?.offers[0];
  const notification = useRef('');
  useEffect(() => {
    if (!select) {
      notification.current = '';
      return;
    }
    const identity = [state?.profile.id, select.orderId, select.version].join('/');
    if (notification.current === identity) return;
    notification.current = identity;
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      const n = new Notification('Delivery offer', {
        body: select.restaurant.name + ' · ' + money(select.fee),
        tag: select.orderId,
      });
      n.onclick = () => {
        window.focus();
        void refetch().then(({ data }) => {
          if (
            data?.profile.id === state?.profile.id &&
            data?.offers.some((o) => o.orderId === select.orderId && o.version === select.version)
          )
            go('offer/' + select.orderId);
        });
      };
    }
  }, [select, refetch, state?.profile.id]);
  const root = screen in tabs && !(screen === 'work' && state?.profile.shiftAt);
  const props = { state: state!, screen, go, back, run };
  const render = () => {
    if (auth === undefined || (!fonts && !fontError) || (auth && !state && !fetchError))
      return (
        <View style={[S.full, { justifyContent: 'center', alignItems: 'center' }]}>
          <Brand />
        </View>
      );
    if (auth && !state)
      return (
        <Page title="Connection lost">
          <Art id={8} />
          <Button on={() => run('refresh')}>Retry</Button>
        </Page>
      );
    if (access.includes(screen) || !state) return <Access {...props} />;
    if (state.trip && screen !== 'support') return <Trip key={state.trip.stage} {...props} />;
    if (['work', 'orders', 'search', 'offerClosed'].includes(screen) || screen.startsWith('offer/'))
      return <Work {...props} />;
    return <Account {...props} />;
  };
  const move = () => {
    const j = state?.trip;
    const target = j?.destination ?? j?.restaurant;
    if (target) {
      mockPoint.current = { lat: target.latitude, lng: target.longitude };
      void run('position');
    }
  };
  const simBar = __DEV__ && state?.simulate && (
    <View style={[S.pair, { paddingHorizontal: 10, backgroundColor: '#E3EBF4', minHeight: 34 }]}>
      <T small>{simulation ? 'Dev · Simulated GPS & map' : 'Dev · Device GPS · Simulated map'}</T>
      {simulation && state?.trip && (
        <Pressable accessibilityRole="button" onPress={move} style={{ paddingVertical: 8 }}>
          <T small bold>
            Move to stop
          </T>
        </Pressable>
      )}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#E9EDF2', alignItems: 'center', justifyContent: 'center' }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          width: '100%',
          maxWidth: width > 540 ? 390 : undefined,
          height: '100%',
          maxHeight: width > 540 ? Math.min(height, 900) : undefined,
          backgroundColor: 'white',
          overflow: 'hidden',
          borderRadius: width > 540 ? 22 : 0,
        }}
      >
        {simBar}
        {!!(error || (fetchError && auth)) && (
          <Pressable
            accessibilityRole="alert"
            onPress={() => {
              alert('');
              if (auth) void refetch();
            }}
            style={{ padding: 12, backgroundColor: '#FFE8E4' }}
          >
            <T color="#99372A" small>
              {error || 'Offline · Last confirmed state. Tap to retry.'}
            </T>
          </Pressable>
        )}
        {root && select && ['wallet', 'profile'].includes(screen) && (
          <Button secondary on={() => go('offer/' + select.orderId)}>
            {select.restaurant.name} · {money(select.fee)} · View
          </Button>
        )}
        {render()}
        {root && state && (
          <View
            style={[S.row, { gap: 0, borderTopWidth: 1, borderColor: '#DCE3E9', paddingTop: 12, paddingBottom: 22 }]}
          >
            {Object.entries(tabs)
              .filter(([name]) => !state.branch || name !== 'work')
              .map(([name, icon]) => (
                <Pressable
                  key={name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: name === screen }}
                  onPress={() => go(name)}
                  style={{ flex: 1, alignItems: 'center', gap: 3 }}
                >
                  <Icon name={icon} color={screen === name ? orange : muted} />
                  <T small color={screen === name ? '#C45100' : muted}>
                    {name[0]!.toUpperCase() + name.slice(1)}
                  </T>
                </Pressable>
              ))}
          </View>
        )}
        {busy && (
          <View style={{ position: 'absolute', inset: 0, backgroundColor: '#FFFFFF80', justifyContent: 'center' }}>
            <ActivityIndicator color={ink} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <QueryClientProvider client={query}>
      <Session />
    </QueryClientProvider>
  );
}
