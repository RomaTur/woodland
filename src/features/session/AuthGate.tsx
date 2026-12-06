import React, { createContext, useContext } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button, Field, Notice, palette, styles } from '../../shared/ui';
import { Icon } from '../../shared/ui/Icon';
import { auth } from './AuthGate.styles';
import { useInspectorSession } from './useInspectorSession';

interface InspectorSession {
  name: string;
  lock: () => Promise<void>;
}
const Context = createContext<InspectorSession | null>(null);
export function useInspector() {
  const context = useContext(Context);
  if (!context) throw new Error('Inspector session missing');
  return context;
}
export function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    known,
    session,
    loading,
    name,
    setName,
    pin,
    setPin,
    confirm,
    setConfirm,
    busy,
    error,
    submit,
    lock,
  } = useInspectorSession();
  if (loading)
    return (
      <View style={auth.loading}>
        <ActivityIndicator color={palette.leaf} />
      </View>
    );
  if (session)
    return (
      <Context.Provider
        value={{
          name: session.name,
          lock,
        }}
      >
        {children}
      </Context.Provider>
    );
  return (
    <ScrollView
      testID="auth-scroll"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={auth.scrollContent}
    >
      <View style={auth.form}>
        <Text style={auth.wordmark}>Woodland</Text>
        <Text accessibilityRole="header" style={[styles.title, auth.center]}>
          {known ? 'Вход инспектора' : 'Профиль инспектора'}
        </Text>
        {known ? (
          <Text style={[styles.muted, auth.center]}>{known.name}</Text>
        ) : (
          <Field
            label="Имя инспектора"
            testID="auth-name"
            value={name}
            onChangeText={setName}
            editable={!busy}
          />
        )}
        <View style={auth.pinFields}>
          <View style={auth.pinField}>
            <Text style={styles.label}>PIN · 6 цифр</Text>
            <TextInput
              style={[styles.input, known && auth.unlockPin]}
              testID="auth-pin"
              accessibilityLabel="PIN"
              value={pin}
              onChangeText={value => setPin(value.replace(/\D/g, ''))}
              secureTextEntry
              keyboardType="number-pad"
              showSoftInputOnFocus={!known}
              maxLength={6}
              editable={!busy}
            />
          </View>
          {!known && (
            <View style={auth.pinField}>
              <Text style={styles.label}>Повторите PIN</Text>
              <TextInput
                style={styles.input}
                testID="auth-confirm"
                accessibilityLabel="Повторите PIN"
                value={confirm}
                onChangeText={value => setConfirm(value.replace(/\D/g, ''))}
                secureTextEntry
                keyboardType="number-pad"
                maxLength={6}
                editable={!busy}
              />
            </View>
          )}
        </View>
        {known && (
          <View style={auth.keypad}>
            {[
              '1',
              '2',
              '3',
              '4',
              '5',
              '6',
              '7',
              '8',
              '9',
              '',
              '0',
              'delete',
            ].map(key =>
              key ? (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'delete' ? 'Удалить цифру' : key}
                  disabled={
                    busy ||
                    (key === 'delete' ? pin.length === 0 : pin.length >= 6)
                  }
                  onPress={() =>
                    setPin(current =>
                      key === 'delete'
                        ? current.slice(0, -1)
                        : (current + key).slice(0, 6),
                    )
                  }
                  style={({ pressed }) => [
                    auth.key,
                    pressed && auth.pressedKey,
                  ]}
                >
                  {key === 'delete' ? (
                    <Icon name="chevron-left" size={20} />
                  ) : (
                    <Text style={auth.keyNumber}>{key}</Text>
                  )}
                </Pressable>
              ) : (
                <View key="space" style={auth.keySpace} />
              ),
            )}
          </View>
        )}
        {!!error && <Notice text={error} />}
        <Button testID="auth-submit" busy={busy} onPress={submit}>
          {known ? 'Начать работу' : 'Создать профиль'}
        </Button>
        {!known && (
          <Text style={styles.muted}>
            Локальный демопрофиль. PIN нельзя восстановить. Удаление данных
            приложения удалит осмотры и отчёты.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
