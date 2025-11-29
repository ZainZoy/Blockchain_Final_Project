// Shared components and utilities
class DeAutoApp {
    constructor() {
        this.currentPage = 'home';
        this.contracts = null;
        this.currentUser = null;
    }

    // Navigation
    navigateTo(page) {
        this.currentPage = page;
        this.updateActiveNav();
        this.loadPageContent();
    }

    updateActiveNav() {
        // Update navigation active states
        document.querySelectorAll('nav a').forEach(link => {
            link.classList.remove('text-primary', 'font-bold');
            link.classList.add('text-white/80', 'font-medium');
        });

        const activeLink = document.querySelector(`nav a[href="#${this.currentPage}"]`);
        if (activeLink) {
            activeLink.classList.remove('text-white/80', 'font-medium');
            activeLink.classList.add('text-primary', 'font-bold');
        }
    }

    // Wallet connection
    async connectWallet() {
        if (!window.ethereum) {
            alert("Please install MetaMask first!");
            return;
        }

        try {
            await window.ethereum.request({ method: 'eth_requestAccounts' });
            const accounts = await window.ethereum.request({ method: 'eth_accounts' });

            if (accounts.length > 0) {
                this.currentUser = accounts[0];
                this.updateWalletUI();
                await this.loadContracts();

                // Load page-specific data
                if (this.currentPage === 'marketplace') {
                    await this.loadMarketplace();
                } else if (this.currentPage === 'my-garage') {
                    await this.loadMyGarage();
                }
            }
        } catch (error) {
            console.error('Error connecting wallet:', error);
            alert('Error connecting wallet. Please try again.');
        }
    }

    updateWalletUI() {
        const walletButtons = document.querySelectorAll('#connectWalletBtn, .connect-wallet-btn');
        const walletInfo = document.querySelectorAll('#walletInfo, .wallet-info');

        walletButtons.forEach(btn => {
            btn.innerHTML = '<span class="truncate">Connected</span>';
            btn.classList.add('connected');
        });

        walletInfo.forEach(info => {
            if (info) {
                const address = this.currentUser.substring(0, 6) + '...' + this.currentUser.substring(this.currentUser.length - 4);
                info.innerHTML = `<p class="text-white">Connected: <span class="text-primary">${address}</span></p>`;
                info.classList.remove('hidden');
            }
        });
    }

    // Contract management
    async loadContracts() {
        if (!this.currentUser) return;

        try {
            const provider = new ethers.providers.Web3Provider(window.ethereum);
            const signer = provider.getSigner();

            const nft = new ethers.Contract(carNftAddress, CarNFT.abi, signer);
            const market = new ethers.Contract(marketplaceAddress, CarMarketplace.abi, signer);

            this.contracts = { nft, market, signer };
            return this.contracts;
        } catch (error) {
            console.error('Error loading contracts:', error);
            return null;
        }
    }

    // Modal management
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'block';
        }
    }

    hideModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'none';
        }
    }

    // Initialize app
    init() {
        this.setupEventListeners();
        this.checkWalletConnection();
        this.loadPageContent();
    }

    setupEventListeners() {
        // Wallet connection
        document.addEventListener('click', (e) => {
            if (e.target.closest('#connectWalletBtn') || e.target.closest('.connect-wallet-btn')) {
                this.connectWallet();
            }
        });

        // Modal close buttons
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('close-modal')) {
                const modal = e.target.closest('.modal');
                if (modal) modal.style.display = 'none';
            }
        });

        // Close modal when clicking outside
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });

        // Navigation
        document.addEventListener('click', (e) => {
            const navLink = e.target.closest('nav a');
            if (navLink && navLink.getAttribute('href').startsWith('#')) {
                e.preventDefault();
                const page = navLink.getAttribute('href').substring(1);
                this.navigateTo(page);
            }
        });

        // Listen for account changes
        if (window.ethereum) {
            window.ethereum.on('accountsChanged', (accounts) => {
                if (accounts.length === 0) {
                    this.currentUser = null;
                    this.resetWalletUI();
                } else {
                    this.currentUser = accounts[0];
                    this.updateWalletUI();
                }
            });
        }
    }

    resetWalletUI() {
        const walletButtons = document.querySelectorAll('#connectWalletBtn, .connect-wallet-btn');
        const walletInfo = document.querySelectorAll('#walletInfo, .wallet-info');

        walletButtons.forEach(btn => {
            btn.innerHTML = '<span class="truncate">Connect Wallet</span>';
            btn.classList.remove('connected');
        });

        walletInfo.forEach(info => {
            if (info) {
                info.classList.add('hidden');
            }
        });
    }

    async checkWalletConnection() {
        if (window.ethereum) {
            const accounts = await window.ethereum.request({ method: 'eth_accounts' });
            if (accounts.length > 0) {
                this.currentUser = accounts[0];
                this.updateWalletUI();
                await this.loadContracts();
            }
        }
    }

    loadPageContent() {
        // This will be implemented per page
        console.log(`Loading content for: ${this.currentPage}`);
    }

    // Notification system
    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `fixed top-4 right-4 p-4 rounded-lg border z-50 transition-all duration-300 transform translate-x-full`;

        const colors = {
            success: 'bg-green-600 border-green-500 text-white',
            error: 'bg-red-600 border-red-500 text-white',
            info: 'bg-blue-600 border-blue-500 text-white',
            warning: 'bg-yellow-600 border-yellow-500 text-white'
        };

        notification.className += ` ${colors[type] || colors.info}`;
        notification.innerHTML = `
            <div class="flex items-center gap-2">
                <span>${message}</span>
                <button onclick="this.parentElement.parentElement.remove()" class="ml-2 text-white/80 hover:text-white">×</button>
            </div>
        `;

        document.body.appendChild(notification);

        // Animate in
        setTimeout(() => {
            notification.classList.remove('translate-x-full');
        }, 100);

        // Auto remove after 5 seconds
        setTimeout(() => {
            notification.classList.add('translate-x-full');
            setTimeout(() => notification.remove(), 300);
        }, 5000);
    }

    // Network checking
    async checkNetwork() {
        if (!window.ethereum) return false;

        try {
            const chainId = await window.ethereum.request({ method: 'eth_chainId' });
            const supportedChains = ['0x1', '0x89', '0xaa36a7']; // Mainnet, Polygon, Sepolia

            if (!supportedChains.includes(chainId)) {
                this.showNotification('Please switch to a supported network (Ethereum, Polygon, or Sepolia)', 'warning');
                return false;
            }
            return true;
        } catch (error) {
            console.error('Error checking network:', error);
            return false;
        }
    }

    // Enhanced wallet connection with network check
    async connectWallet() {
        if (!window.ethereum) {
            this.showNotification("Please install MetaMask first!", 'error');
            return;
        }

        try {
            // Check network first
            const networkOk = await this.checkNetwork();
            if (!networkOk) return;

            await window.ethereum.request({ method: 'eth_requestAccounts' });
            const accounts = await window.ethereum.request({ method: 'eth_accounts' });

            if (accounts.length > 0) {
                this.currentUser = accounts[0];
                this.updateWalletUI();
                await this.loadContracts();

                this.showNotification('Wallet connected successfully!', 'success');

                // Load page-specific data
                if (this.currentPage === 'marketplace') {
                    await this.loadMarketplace();
                } else if (this.currentPage === 'my-garage') {
                    await this.loadMyGarage();
                }
            }
        } catch (error) {
            console.error('Error connecting wallet:', error);
            this.showNotification('Error connecting wallet. Please try again.', 'error');
        }
    }
}

// Initialize the app
const deAutoApp = new DeAutoApp();

// Export for use in other files
window.deAutoApp = deAutoApp;