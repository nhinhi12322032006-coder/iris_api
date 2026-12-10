// Token truy cập chỉ nằm trong bộ nhớ của tab Iris.
(() => {
    const base = (window.IRIS_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
    window.irisApiUrl = path => new URL(path, base + '/').href;
    window.irisAccessToken = async () => {
        await window.irisAuthReady;
        return window.irisSessionToken();
    };
    window.irisApiFetch = async (path, options = {}) => {
        const token = await window.irisAccessToken();
        if (!token) {
            window.dispatchEvent(new Event('irisai-logout'));
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }
        const headers = new Headers(options.headers);
        headers.set('Authorization', 'Bearer ' + token);
        const response = await fetch(irisApiUrl(path), { ...options, headers });
        if (response.status === 401) window.dispatchEvent(new Event('irisai-logout'));
        return response;
    };
})();
