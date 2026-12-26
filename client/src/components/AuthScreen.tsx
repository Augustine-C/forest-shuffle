import { useState, type FormEvent } from 'react';
import type { AccountProfile } from '../../../shared/types';
import { apiRequest } from '../services/api';
import { useI18n } from '../i18n';
import Scene from './forest/Scene';
import { story } from './forest/composition';

export default function AuthScreen({ onAuthenticated, onPractice }: { onPractice: () => void; onAuthenticated: (account: AccountProfile) => void }) {
    const { language } = useI18n();
    const [registering, setRegistering] = useState(false);
    const [username, setUsername] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const text = language === 'zh-CN' ? {
        title: registering ? '创建账号' : '欢迎回来', username: '用户名', displayName: '游戏显示名', password: '密码', submit: registering ? '注册并进入' : '登录', switch: registering ? '已有账号？登录' : '首次到访？创建账号', hint: '登录后可在任何设备恢复未完成的游戏。'
    } : {
        title: registering ? 'Create account' : 'Welcome back', username: 'Username', displayName: 'Display name', password: 'Password', submit: registering ? 'Create account' : 'Sign in', switch: registering ? 'Already registered? Sign in' : 'New here? Create an account', hint: 'Sign in to restore unfinished games from any device.'
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true); setError('');
        try {
            const result = await apiRequest<{ account: AccountProfile }>(registering ? '/api/auth/register' : '/api/auth/login', {
                method: 'POST',
                body: JSON.stringify(registering ? { username, displayName, password } : { username, password })
            });
            onAuthenticated(result.account);
        } catch (caught) { setError((caught as Error).message); }
        finally { setBusy(false); }
    };

    return <main className="forest-entry">
        <Scene cover figures={story} />
        <section className="entry-brand">
            <img src="/grove.svg" alt="" />
            <h1>Forest Shuffle</h1>
        </section>
        <button className="try-forest" onClick={onPractice}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="currentColor"><path d="M4 2v16l14-8z"/></svg>
            {language === 'zh-CN' ? '体验 3D 森林' : 'Try the 3D forest'}
        </button>
        <a href="/guide.html" className="guide-entry">{language === 'zh-CN' ? '物种图鉴' : 'Field guide'} ↗</a>
        <form className="entry-form" onSubmit={submit}>
            <img src="/grove.svg" alt="" />
            <h2>{text.title}</h2>
            <p>{text.hint}</p>
            <label><span>{text.username}</span><input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required minLength={3} maxLength={32} /></label>
            {registering && <label><span>{text.displayName}</span><input autoComplete="nickname" value={displayName} onChange={event => setDisplayName(event.target.value)} required maxLength={32} /></label>}
            <label><span>{text.password}</span><input type="password" autoComplete={registering ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} required minLength={8} maxLength={128} /></label>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="account-primary" disabled={busy}>{busy ? '…' : text.submit}</button>
            <button type="button" className="entry-link" onClick={() => { setRegistering(value => !value); setError(''); }}>{text.switch}</button>
        </form>
    </main>;
}
