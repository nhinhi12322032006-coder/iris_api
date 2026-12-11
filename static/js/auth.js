// SSO tự xây dùng mã một lần, state và PKCE S256.
(() => {
    const root = location.origin + '/';
    const transactionKey = 'iris_sso_transaction';
    let config;
    let accessToken;
    let expiresAt = 0;

    const panel = document.getElementById('iris-sign-in');
    const status = document.getElementById('iris-sign-in-message');
    const retry = document.getElementById('iris-sign-in-retry');
    retry.onclick = () => location.replace(root);

    function showError(error) {
        document.body.classList.remove('is-authenticated');
        status.textContent = error.message || 'Chưa kết nối được Nova Studio.';
        panel.hidden = false;
        retry.hidden = false;
    }

    async function json(url, service, options = {}) {
        // Các yêu cầu đọc có thể thử lại khi Render đang khởi động dịch vụ.
        // Nova chỉ cho sử dụng mã đăng nhập một lần, nên gửi POST đúng một lần.
        const readOnly = !options.method;
        const deadline = performance.now() + (readOnly ? 90_000 : 40_000);
        while (performance.now() < deadline) {
            let response;
            try {
                const remaining = Math.ceil(deadline - performance.now());
                response = await fetch(url, {
                    ...options, cache: 'no-store',
                    signal: AbortSignal.timeout(readOnly ? Math.min(20_000, remaining) : remaining),
                });
                if (response.ok && response.headers.get('Content-Type')?.includes('application/json')) {
                    return await response.json();
                }
            } catch {
                // Lỗi mạng và quá thời gian được xử lý theo loại yêu cầu bên dưới.
            }
            if (response && !response.ok && ![408, 502, 503, 504].includes(response.status)) {
                throw new Error('Yêu cầu đăng nhập không thành công. Hãy thử lại.');
            }
            if (!readOnly) break;
            status.textContent = `Đang chờ ${service} phản hồi…`;
            const wait = Math.min(1_500, Math.max(0, deadline - performance.now()));
            await new Promise(resolve => setTimeout(resolve, wait));
        }
        throw new Error(`${service} chưa phản hồi. Bấm Thử lại để kết nối lại.`);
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
        let transaction;
        if (code) {
            history.replaceState(null, '', root);
            transaction = JSON.parse(sessionStorage.getItem(transactionKey) || 'null');
            sessionStorage.removeItem(transactionKey);
            if (!transaction || query.get('state') !== transaction.state) {
                throw new Error('Yêu cầu đăng nhập đã hết hiệu lực. Hãy thử lại.');
            }
        }
        config = await json(irisApiUrl('/auth/config'), 'API Iris');
        if (!code) {
            status.textContent = 'Đang kết nối với Nova Studio…';
            await json(config.issuer + '/health', 'Nova Studio');
            await begin();
            return new Promise(() => {}); // Trình duyệt đang chuyển sang SSO.
        }
        status.textContent = 'Đang xác nhận đăng nhập với Nova Studio…';
        const token = await json(config.issuer + '/token', 'Nova Studio', {
            method: 'POST',
            body: new URLSearchParams({
                grant_type: 'authorization_code', client_id: config.client_id, redirect_uri: root,
                code, code_verifier: transaction.verifier,
            }),
        });
        const account = await json(irisApiUrl('/auth/me'), 'API Iris', {
            headers: { Authorization: 'Bearer ' + token.access_token },
        });
        accessToken = token.access_token;
        expiresAt = Date.now() + token.expires_in * 1000;
        document.getElementById('account-name').textContent = account.username;
        document.body.classList.add('is-authenticated');
        panel.hidden = true;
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
