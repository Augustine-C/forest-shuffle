import { useState, type FormEvent } from 'react';
import type { AccountProfile } from '../../../shared/types';
import { accountMessage, apiRequest } from '../services/api';
import { inviteCode } from './roomFlow';
import { useI18n } from '../i18n';
import Scene from './forest/Scene';
import { story } from './forest/composition';
import { HudIcon } from './forest/ForestHud';
import './Woodland.css';
import './AuthScreen.css';

interface Props {
  onPractice: () => void;
  onAuthenticated: (account: AccountProfile) => void;
}

export function ForestLoading({ restoring = false }: { restoring?: boolean }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  return <main className="loading-screen" role="status">
    <HudIcon name="forest" />
    <strong>{t('forestShuffle')}</strong>
    {restoring ? (zh ? '正在恢复对局…' : 'Restoring game…') : (zh ? '正在进入森林…' : 'Entering the forest…')}
  </main>;
}

export default function AuthScreen({ onAuthenticated, onPractice }: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const [registering, setRegistering] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const invite = inviteCode(new URLSearchParams(location.search).get('room') ?? '');
  const usernameHint = zh ? '3–32 位英文字母、数字或 . _ -' : '3–32 letters, digits or . _ -';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (registering && !/^[a-z0-9_.-]{3,32}$/i.test(String(body.username).trim())) {
      setError('Invalid username');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ account: AccountProfile }>(registering ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
      });
      onAuthenticated(result.account);
    } catch (caught) {
      const message = (caught as Error).message;
      setError(message);
      setBusy(false);
    }
  };

  return <main className="forest-entry" lang={language}>
    <Scene cover figures={story} />
    <header className="entry-brand">
      <div className="lobby-brand"><HudIcon name="forest" />{zh ? 'Forest Shuffle' : t('buildWoodland')}</div>
      <h1>{t('forestShuffle')}</h1>
    </header>
    <form className="entry-form" onSubmit={submit} aria-labelledby="entry-title" aria-busy={busy}>
      <div className="entry-crest"><span className="lobby-avatar" /></div>
      <h2 id="entry-title">{registering ? (zh ? '创建账号' : 'Create account') : (zh ? '欢迎回来' : 'Welcome back')}</h2>
      {invite ? <p>{zh ? '登录后可加入房间 ' + invite : 'Sign in to join room ' + invite}</p> : !registering && <p>{zh ? '登录后，在任意设备继续你的对局。' : 'Continue your games on any device.'}</p>}
      <label>{zh ? '用户名' : 'Username'}
        <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
          placeholder={registering ? usernameHint : undefined} required minLength={3} maxLength={32} />
      </label>
      {registering && <label>{zh ? '游戏显示名' : 'Display name'}
        <input name="displayName" autoComplete="nickname" required maxLength={32} />
      </label>}
      <div className="entry-password">
        <label>{zh ? '密码' : 'Password'}
          <input name="password" type={visible ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'}
            placeholder={registering ? (zh ? '至少 8 位' : '8 or more characters') : undefined} required minLength={8} maxLength={128} />
        </label>
        <button type="button" onClick={() => setVisible(!visible)}
          aria-label={visible ? (zh ? '隐藏密码' : 'Hide password') : (zh ? '显示密码' : 'Show password')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12Q12-4 22 12Q12 28 2 12Z" /><circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3L21 21" />}
          </svg>
        </button>
      </div>
      {error && <p className="account-error" role="alert">{error === 'Invalid username' ? usernameHint : accountMessage(error, zh)}</p>}
      <button className="account-primary" disabled={busy}>
        {busy ? (zh ? registering ? '正在创建账号…' : '正在登录…' : registering ? 'Creating account…' : 'Signing in…') : registering ? (zh ? '注册并进入' : 'Create account') : (zh ? '登录' : 'Sign in')}
        <HudIcon name="back" />
      </button>
      <button type="button" className="entry-link" disabled={busy}
        onClick={() => { setRegistering(!registering); setVisible(false); setError(''); }}>
        {registering ? (zh ? '已有账号？' : 'Already registered? ') : (zh ? '首次到访？' : 'New here? ')}
        <strong>{registering ? (zh ? '登录' : 'Sign in') : (zh ? '创建账号' : 'Create account')}</strong>
      </button>
    </form>
    <nav className="entry-links">
      <button className="try-forest" onClick={onPractice} disabled={busy}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l13-8Z" /></svg>
        {zh ? '教学与自由练习' : 'Lessons & free play'}
      </button>
      <a href="/guide.html"><HudIcon name="fan" />{zh ? '物种图鉴' : 'Field guide'}</a>
    </nav>
  </main>;
}
