import React, { useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import * as Location from 'expo-location';
import { SERVICE_CITIES } from '@uzbite/shared/delivery';
import { Art, Brand, Button, Field, Page, Row, T, label } from './ui/kit';
import type { Run, State, Branch } from './api/client';
export const cityName = (code: string) => SERVICE_CITIES.find((c) => c.code === code)?.name.en ?? code;
export async function photo(camera: boolean) {
  if (Platform.OS !== 'web' && camera && !(await Picker.requestCameraPermissionsAsync()).granted)
    throw Error('Camera access denied. Allow access in Settings and retry.');
  const options = { mediaTypes: ['images'] as Picker.MediaType[], base64: true, allowsEditing: true, quality: 0.45 };
  const result = await (camera ? Picker.launchCameraAsync : Picker.launchImageLibraryAsync)(options);
  if (result.canceled) return null;
  const item = result.assets[0]!;
  if (!item.base64 || item.base64.length > 1099900) throw Error('Use a smaller photo (under 800 KB).');
  return 'data:image/' + (item.base64.startsWith('iVB') ? 'png' : 'jpeg') + ';base64,' + item.base64;
}
export function Access({
  screen,
  go,
  back,
  run,
  state,
}: {
  screen: string;
  go: (s: string) => void;
  back: () => void;
  run: Run;
  state?: State;
}) {
  const [email, E] = useState(''),
    [pass, P] = useState(''),
    [repeat, R] = useState(''),
    [phone, H] = useState('+998'),
    [first, F] = useState(''),
    [last, L] = useState(''),
    [doc, D] = useState(''),
    [face, A] = useState<string | null>(null),
    [code, C] = useState(''),
    [branch, B] = useState<Branch>(),
    [query, Q] = useState(''),
    [error, X] = useState(''),
    [token, K] = useState('');
  const p = state?.profile,
    setup = p?.review === 'SETUP' || p?.review === 'REJECTED';
  const msg = error ? <T color="#AC3028">{error}</T> : null;
  if (!state) {
    const register = screen === 'register',
      recover = screen === 'recover',
      reset = screen === 'reset';
    const submit = () => {
      X('');
      if ((register || reset) && (pass.length < 8 || pass !== repeat))
        return X('Use 8–72 characters and matching passwords.');
      if (register && !/^\+998\d{9}$/.test(phone)) return X('Enter nine digits after +998.');
      if (!reset && !/^\S+@\S+\.\S+$/.test(email)) return X('Enter a valid email address.');
      void run(
        '/auth/' + screen,
        reset
          ? { token, password: pass }
          : recover
            ? { email }
            : { email, password: pass, ...(register ? { phone } : {}) },
        recover ? 'sent' : reset ? 'login' : 'home',
        () => {
          P('');
          R('');
        },
      );
    };
    if (screen === 'sent')
      return (
        <Page title="Check your email" back={() => go('login')}>
          <T>If the account exists, instructions are available for 15 minutes.</T>
          <Button on={() => go('reset')}>Enter reset token</Button>
          <Button secondary on={() => go('login')}>
            Return to sign in
          </Button>
        </Page>
      );
    return (
      <Page
        back={screen === 'login' ? undefined : () => go('login')}
        footer={
          <>
            <Button on={submit}>
              {register ? 'Create account' : recover ? 'Send instructions' : reset ? 'Save password' : 'Sign in'}
            </Button>
            {screen === 'login' && (
              <Button secondary on={() => go('register')}>
                Create account
              </Button>
            )}
          </>
        }
      >
        {screen === 'login' && (
          <>
            <Brand />
            <Art id={1} />
          </>
        )}
        <T title>{register ? 'Create account' : recover ? 'Forgot password?' : reset ? 'Reset password' : 'Sign in'}</T>
        {register && <Field title="Phone" value={phone} onChangeText={H} keyboardType="phone-pad" />}
        {reset ? (
          <Field title="Reset token" value={token} onChangeText={K} />
        ) : (
          <Field title="Email" value={email} onChangeText={E} keyboardType="email-address" />
        )}
        {!recover && (
          <Field
            title="Password"
            secret
            value={pass}
            onChangeText={P}
            onSubmitEditing={register || reset ? undefined : submit}
          />
        )}
        {(register || reset) && <Field title="Repeat password" secret value={repeat} onChangeText={R} />}
        {msg}
        {screen === 'login' && (
          <Button plain on={() => go('recover')}>
            Forgot password?
          </Button>
        )}
      </Page>
    );
  }
  if (screen === 'identity' || screen === 'camera') {
    if (screen === 'camera')
      return (
        <Page title="Face photo" back={() => go('identity')}>
          <T>Center your face in good light. Only identity reviewers can see this image.</T>
          {face && <Image source={{ uri: face }} style={{ height: 270, width: '100%', resizeMode: 'contain' }} />}
          {msg}
          <Button
            on={() =>
              void photo(true)
                .then((v) => {
                  if (v) A(v);
                })
                .catch((e) => X(e.message))
            }
          >
            {face ? 'Retake' : 'Take photo'}
          </Button>
          {face && (
            <Button secondary on={() => go('identity')}>
              Use photo
            </Button>
          )}
          {Platform.OS !== 'web' && (
            <Button plain on={() => void Linking.openSettings()}>
              Open settings
            </Button>
          )}
        </Page>
      );
    return (
      <Page
        title="Verify your identity"
        footer={
          <Button
            disabled={!face}
            on={() => {
              if (!first || !last || !/^[A-Z]{2}\d{7}$/.test(doc))
                return X('Enter your names and two letters followed by seven digits.');
              void run('/identity', { first, last, document: doc, photo: face }, p?.city ? 'permissions' : 'mode');
            }}
          >
            Continue
          </Button>
        }
      >
        {state.quickStart ? (
          <>
            <T dim>Use a test identity to try deliveries without uploading personal documents.</T>
            <Button secondary on={() => run('/demo-identity', {}, p?.city ? 'permissions' : 'mode')}>
              Use test identity
            </Button>
          </>
        ) : (
          <T dim>Only authorized reviewers can see your ID and face photo.</T>
        )}
        <Field title="First name" value={first} onChangeText={F} />
        <Field title="Last name" value={last} onChangeText={L} />
        <Field
          title="Document number"
          value={doc}
          maxLength={9}
          placeholder="AB1234567"
          onChangeText={(v) => D(v.toUpperCase())}
        />
        <Row icon="camera" on={() => go('camera')}>
          {face ? 'Review photo' : 'Take face photo'}
        </Row>
        {msg}
        <Button plain on={() => run('/logout', {}, 'login')}>
          Sign out
        </Button>
      </Page>
    );
  }
  if (screen === 'mode')
    return (
      <Page
        title=""
        footer={
          <>
            <Button on={() => go('invite')}>I have a code</Button>
            <Button secondary on={() => go('city')}>
              Work independently
            </Button>
          </>
        }
      >
        <View style={{ marginTop: 160, gap: 16 }}>
          <T center title>
            Do you have a restaurant invitation?
          </T>
          <T center dim>
            Join one branch with a code or find nearby orders independently.
          </T>
        </View>
      </Page>
    );
  if (screen === 'invite')
    return (
      <Page title="Invitation code" back={back}>
        <Field
          title="Restaurant code"
          value={code}
          placeholder="XXXX-XXXX"
          maxLength={9}
          onChangeText={(v) => {
            B(undefined);
            C(
              v
                .replace(/[^a-z0-9]/gi, '')
                .toUpperCase()
                .replace(/^(.{4})(.+)$/, '$1-$2'),
            );
          }}
        />
        {branch ? (
          <>
            <T title>{branch.name}</T>
            <T>{branch.addressText}</T>
            <T dim>You’ll only receive offers from this branch. Joining keeps you off shift.</T>
            <Button on={() => run('/join', { code, branchId: branch.id }, setup ? 'transport' : 'home')}>
              Join restaurant
            </Button>
          </>
        ) : (
          <Button on={() => run('/preview', { code }, undefined, (r) => B(r.branch))}>Check code</Button>
        )}
      </Page>
    );
  if (screen === 'city') {
    const cities = SERVICE_CITIES.filter((c) =>
      Object.values(c.name).join(' ').toLowerCase().includes(query.toLowerCase()),
    );
    return (
      <Page title="Work area" back={back}>
        <Field title="Search cities" value={query} onChangeText={Q} />
        {!cities.length && (
          <Button secondary on={() => Q('')}>
            No matches · Clear
          </Button>
        )}
        {cities.map((c) => (
          <Row
            key={c.code}
            value={c.code === p?.city ? 'Selected' : ''}
            on={() => run('/city', { city: c.code }, setup ? 'transport' : undefined, setup ? undefined : back)}
          >
            {c.name.en}
          </Row>
        ))}
      </Page>
    );
  }
  if (screen === 'transport')
    return (
      <Page title="Transport" back={back}>
        <T dim>Your vehicle changes the estimated travel time.</T>
        {['WALK', 'BICYCLE', 'SCOOTER', 'CAR'].map((t) => (
          <Row
            key={t}
            icon={t === 'BICYCLE' ? 'bicycle' : t === 'WALK' ? 'user' : 'delivery'}
            value={t === p?.transport ? 'Selected' : ''}
            on={() => run('/transport', { transport: t }, setup ? 'permissions' : undefined, setup ? undefined : back)}
          >
            {label(t)}
          </Row>
        ))}
      </Page>
    );
  if (screen === 'permissions')
    return (
      <Page
        title="Permissions"
        footer={
          <Button on={() => run('/submit', {}, 'home')}>
            {state.quickStart ? 'Finish setup' : 'Submit for review'}
          </Button>
        }
      >
        {state.quickStart && <T bold>Local demo · Start a shift immediately after setup.</T>}
        <T>Location is needed for matching and sharing your active route. You can grant it before your first shift.</T>
        <Button
          secondary
          on={async () => {
            const result = await Location.requestForegroundPermissionsAsync();
            X(result.granted ? 'Location enabled.' : 'Location blocked. Check your browser or device permissions.');
          }}
        >
          Allow location
        </Button>
        {msg}
        <T dim>Keep the app open to receive live updates. Background tracking requires a supported device.</T>
        {typeof Notification !== 'undefined' && (
          <Button secondary on={async () => X('Notifications ' + (await Notification.requestPermission()))}>
            Allow notifications
          </Button>
        )}
      </Page>
    );
  return (
    <Page
      title="Application status"
      footer={
        <>
          {state.quickStart && p?.review === 'PENDING' ? (
            <Button on={() => run('/submit', {}, 'home')}>Continue in demo</Button>
          ) : (
            <Button on={() => (p?.review === 'REJECTED' ? go('identity') : run('refresh'))}>
              {p?.review === 'REJECTED' ? 'Correct information' : 'Check status'}
            </Button>
          )}
          <Button secondary on={() => run('/logout', {}, 'login')}>
            Sign out
          </Button>
        </>
      }
    >
      <Art id={6} />
      <T title center>
        {p?.review === 'PENDING' ? 'Under review' : label(p!.review)}
      </T>
      <T center dim>
        {state.branch?.name ?? 'Independent mode'} · {cityName(p!.city)}
      </T>
      <T>
        {p?.correction ||
          (state.quickStart && p?.review === 'PENDING'
            ? 'Continue with a local test account while review is pending.'
            : 'You can start a shift once your application is approved.')}
      </T>
      <Button plain on={() => go('support')}>
        Contact support
      </Button>
    </Page>
  );
}
