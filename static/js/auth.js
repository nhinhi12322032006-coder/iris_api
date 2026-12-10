// SSO tự xây dùng mã một lần, state và PKCE S256.
(() => {
    const root = location.origin + '/';
    const transactionKey = 'iris_sso_transaction';
    let config;
    let accessToken;
    let expiresAt = 0;

    function showError(error) {
        document.documentElement.classList.remove('studio-pending');
        const panel = document.createElement('div');
        panel.className = 'sso-error';
        const status = document.createElement('p');
        status.setAttribute('role', 'alert');
        status.textContent = error.message || 'Chưa kết nối được Identity SSO.';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Thử lại';
        retry.onclick = () => location.replace(root);
        panel.append(status, retry);
        document.body.replaceChildren(panel);
    }

    async function json(url, options = {}) {
        let response;
        try {
            response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
        } catch {
            throw new Error('Chưa kết nối được dịch vụ đăng nhập hoặc API Iris. Kiểm tra hai cửa sổ PowerShell.');
        }
        if (!response.ok) throw new Error('Yêu cầu đăng nhập không thành công. Hãy thử lại.');
        return response.json();
    }

    function base64url(bytes) {
        return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    async function begin() {
        const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
        const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
        const challenge = base64url(new Uint8Array(await crypto.subtle.digest(
            'SHA-256', new TextEncoder().encode(verifier),
        )));
        sessionStorage.setItem(transactionKey, JSON.stringify({ verifier, state }));
        const url = new URL(config.issuer + '/authorize');
        url.search = new URLSearchParams({
            client_id: config.client_id, redirect_uri: root, response_type: 'code', state,
            code_challenge: challenge, code_challenge_method: 'S256',
        });
        location.replace(url.href);
    }

    window.irisSessionToken = () => Date.now() < expiresAt ? accessToken : null;
    window.irisAuthReady = (async () => {
        const query = new URLSearchParams(location.search);
        const code = query.get('code');
        if (code) history.replaceState(null, '', root);
        config = await json(irisApiUrl('/auth/config'));
        if (!code) {
            await begin();
            return new Promise(() => {}); // Trình duyệt đang chuyển sang SSO.
        }
        const transaction = JSON.parse(sessionStorage.getItem(transactionKey) || 'null');
        sessionStorage.removeItem(transactionKey);
        if (!transaction || query.get('state') !== transaction.state)
            throw new Error('Yêu cầu đăng nhập đã hết hiệu lực. Hãy thử lại.');
        const token = await json(config.issuer + '/token', {
            method: 'POST',
            body: new URLSearchParams({
                grant_type: 'authorization_code', client_id: config.client_id, redirect_uri: root,
                code, code_verifier: transaction.verifier,
            }),
        });
        const account = await json(irisApiUrl('/auth/me'), {
            headers: { Authorization: 'Bearer ' + token.access_token },
        });
        accessToken = token.access_token;
        expiresAt = Date.now() + token.expires_in * 1000;
        document.getElementById('account-name').textContent = account.username;
        document.body.classList.add('is-authenticated');
        document.documentElement.classList.remove('studio-pending');
        return account;
    })();
    window.irisAuthReady.catch(showError);

    const toggle = document.getElementById('account-menu-toggle');
    const menu = document.getElementById('account-menu');
    function closeMenu() { menu.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }
    toggle.onclick = () => {
        menu.hidden = !menu.hidden;
        toggle.setAttribute('aria-expanded', String(!menu.hidden));
    };
    document.addEventListener('click', event => {
        if (!event.target.closest('.account-actions')) closeMenu();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeMenu();
    });

    function visitAccount(path) {
        window.irisAuthReady.then(() => {
            const url = new URL(config.issuer + path);
            url.searchParams.set('client_id', config.client_id);
            location.assign(url.href);
        }).catch(showError);
    }
    document.getElementById('change-account-name-btn').onclick = () => visitAccount('/account/name');
    document.getElementById('change-password-btn').onclick = () => visitAccount('/account');
    document.getElementById('logout-btn').onclick = () => visitAccount('/logout');
    window.addEventListener('irisai-logout', () => {
        accessToken = null;
        expiresAt = 0;
        location.replace(root);
    });
})();
