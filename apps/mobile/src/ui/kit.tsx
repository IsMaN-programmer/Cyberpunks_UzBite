import assetosh from '../../assets/osh.png';
import assetbrand from '../../assets/brand.png';
import assetart9 from '../../assets/art9.png';
import assetart8 from '../../assets/art8.png';
import assetart7 from '../../assets/art7.png';
import assetart6 from '../../assets/art6.png';
import assetart5 from '../../assets/art5.png';
import assetart4 from '../../assets/art4.png';
import assetart3 from '../../assets/art3.png';
import assetart2 from '../../assets/art2.png';
import assetsign from '../../assets/sign.png';
import React, { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Icon, type IconName } from './Icon';
export const ink = '#1D2935',
  muted = '#607082',
  orange =
    typeof window !== 'undefined' &&
    window.location &&
    (new URLSearchParams(window.location.search).has('contrast') ||
      window.matchMedia?.('(prefers-contrast: more)').matches)
      ? '#B85300'
      : '#F8781D',
  gray = '#EDF0F3',
  line = '#DCE3E9';
export const S = StyleSheet.create({
  full: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  button: {
    minHeight: 54,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  grey: {
    backgroundColor: gray,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  rule: { height: 1, backgroundColor: line },
  page: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 32, flexGrow: 1, gap: 16 },
  text: { fontFamily: 'Body', fontSize: 16, lineHeight: 23, color: ink },
  title: { fontFamily: 'Heading', fontWeight: '600', fontSize: 21, lineHeight: 29 },
  input: {
    backgroundColor: '#F4F6F8',
    borderRadius: 10,
    minHeight: 56,
    paddingHorizontal: 15,
    fontFamily: 'Body',
    fontSize: 16,
    color: ink,
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
export const money = (v: number) => v.toLocaleString('en-US') + ' UZS';
export const km = (v: number) => Math.round(v / 100) / 10 + ' km';
export const min = (v: number) => Math.max(1, Math.round(v / 60)) + ' min';
export const number = (id: string) => '#' + id.slice(-4).toUpperCase();
export const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll('_', ' ');
export const stamp = (s: string) =>
  new Date(s).toLocaleString('en-GB', {
    timeZone: 'Asia/Tashkent',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export const day = (s: string | number) => new Date(+new Date(s) + 18000000).toISOString().slice(0, 10);
export const artwork = [
  assetsign,
  assetart2,
  assetart3,
  assetart4,
  assetart5,
  assetart6,
  assetart7,
  assetart8,
  assetart9,
];
export function Art({ id }: { id: number }) {
  return (
    <Image
      resizeMode="contain"
      source={artwork[id - 1]}
      style={{ width: id === 1 ? '90%' : 192, height: id === 1 ? 208 : 144, alignSelf: 'center' }}
    />
  );
}
export function Brand() {
  return <Image source={assetbrand} style={{ width: 144, height: 44 }} />;
}
export function T({
  children,
  title,
  big,
  small,
  dim,
  bold,
  center,
  color,
  flex,
}: {
  children: ReactNode;
  title?: boolean;
  big?: boolean;
  small?: boolean;
  dim?: boolean;
  bold?: boolean;
  center?: boolean;
  color?: string;
  flex?: boolean;
}) {
  return (
    <Text
      style={[
        S.text,
        { flexShrink: 1 },
        small && { fontSize: 14, lineHeight: 20 },
        bold && { fontFamily: 'Bold' },
        (title || big) && S.title,
        big && { fontSize: 26, lineHeight: 34, fontWeight: '700' },
        dim && { color: muted },
        center && { textAlign: 'center' },
        color ? { color } : null,
        flex && S.full,
      ]}
    >
      {children}
    </Text>
  );
}
export function Button({
  children,
  on,
  secondary,
  plain,
  danger,
  disabled,
  flex,
}: {
  children: ReactNode;
  on: () => void;
  secondary?: boolean;
  plain?: boolean;
  danger?: boolean;
  disabled?: boolean;
  flex?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => [
        S.button,
        {
          flexGrow: flex,
          flexBasis: flex ? 0 : undefined,
          backgroundColor: disabled ? gray : plain ? 'transparent' : secondary ? gray : danger ? '#BB3432' : orange,
          opacity: pressed ? 0.76 : 1,
        },
      ]}
    >
      <Text
        style={[
          S.text,
          {
            fontFamily: 'Heading',
            fontWeight: '600',
            textAlign: 'center',
            color: disabled ? muted : secondary || plain ? ink : 'white',
          },
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Tool({ icon, on, name }: { icon: IconName; on: () => void; name: string }) {
  return (
    <Pressable accessibilityLabel={name} accessibilityRole="button" onPress={on} style={S.grey}>
      <Icon name={icon} color={ink} />
    </Pressable>
  );
}
export function Page({
  children,
  title,
  back,
  right,
  footer,
}: {
  children?: ReactNode;
  title?: string;
  back?: () => void;
  right?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <ScrollView style={S.full} contentContainerStyle={S.page} keyboardShouldPersistTaps="handled">
      {(title || back) && (
        <View style={[S.row, { minHeight: 44 }]}>
          {back && <Tool icon="back" name="Back" on={back} />}
          <T title flex>
            {title}
          </T>
          {right}
        </View>
      )}
      {children}
      {footer && (
        <>
          <View style={S.full} />
          {footer}
        </>
      )}
    </ScrollView>
  );
}
export function Row({
  icon,
  children,
  value,
  on,
}: {
  icon?: IconName;
  children: ReactNode;
  value?: ReactNode;
  on?: () => void;
}) {
  return (
    <Pressable
      onPress={on}
      disabled={!on}
      accessibilityRole={on ? 'button' : undefined}
      style={[S.row, { minHeight: 59, borderBottomWidth: 1, borderColor: line, paddingVertical: 10 }]}
    >
      {icon && <Icon name={icon} color={ink} />}
      <T flex>{children}</T>
      {value != null && (
        <T bold small>
          {value}
        </T>
      )}
      {on && <Icon name="chevron" size={16} color={muted} />}
    </Pressable>
  );
}
export function Pair({ children, value }: { children: ReactNode; value: ReactNode }) {
  return (
    <View style={[S.pair, { minHeight: 30 }]}>
      <T dim>{children}</T>
      <T bold>{value}</T>
    </View>
  );
}
export function Field({ title, secret, ...props }: TextInputProps & { title: string; secret?: boolean }) {
  const [show, toggle] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T small dim>
        {title}
      </T>
      <View style={[S.row, { gap: 0, backgroundColor: '#F4F6F8', borderRadius: 10 }]}>
        <TextInput
          accessibilityLabel={title}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={secret && !show}
          {...props}
          style={[S.input, S.full, props.style]}
        />
        {secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={show ? 'Hide password' : 'Show password'}
            style={S.grey}
            onPress={() => toggle(!show)}
          >
            <T small>{show ? 'Hide' : 'Show'}</T>
          </Pressable>
        )}
      </View>
    </View>
  );
}
export function Logo({ name, url }: { name: string; url?: string }) {
  if (name === 'Osh & Olov' || url?.startsWith('https://'))
    return (
      <Image
        source={name === 'Osh & Olov' ? assetosh : { uri: url }}
        style={{ height: 46, width: 46, borderRadius: 12 }}
      />
    );
  return (
    <View style={S.grey}>
      <T bold>{name.slice(0, 2).toUpperCase()}</T>
    </View>
  );
}
