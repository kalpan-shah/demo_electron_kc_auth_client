const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const loginView = document.getElementById('login-view');
const userView = document.getElementById('user-view');
const userInfoDiv = document.getElementById('userInfo');

loginBtn.addEventListener('click', async () => {
    try {
        console.log('Attempting login...');
        await window.api.login();
        // The UI update is handled by the 'auth-success' listener below
    } catch (error) {
        console.error('Login failed:', error);
        userInfoDiv.innerText = 'Login failed. Check the console for details.';
    }
});

logoutBtn.addEventListener('click', async () => {
    await window.api.logout();
    // Switch back to the login view
    userView.classList.add('hidden');
    loginView.classList.remove('hidden');
    userInfoDiv.innerHTML = '';
});

// Listen for the 'auth-success' event from the main process
window.api.onAuthSuccess((userInfo) => {
    console.log('Login successful!', userInfo);

    // Display user information
    userInfoDiv.innerHTML = `<pre>${JSON.stringify(userInfo, null, 2)}</pre>`;

    // Switch to the logged-in view
    loginView.classList.add('hidden');
    userView.classList.remove('hidden');
});