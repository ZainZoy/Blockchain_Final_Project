// Contract addresses - UPDATE THESE WITH YOUR ACTUAL DEPLOYED CONTRACTS
const carNftAddress = "0x9049D99B7728057D5f948D0d4bdFD41fd6C2Cbe0";
const marketplaceAddress = "0xD4f89851C2e8509A40D7Ef8f7DBB00D3f081C9F6";

// Load ABIs
let CarNFT, CarMarketplace;

async function loadABIs() {
    try {
        const nftResponse = await fetch('./src/abi/CarNFT.json');
        const marketResponse = await fetch('./src/abi/CarMarketplace.json');

        CarNFT = await nftResponse.json();
        CarMarketplace = await marketResponse.json();
    } catch (error) {
        console.error('Error loading ABIs:', error);
    }
}

// Enhanced contract functions
class ContractManager {
    static async getContracts() {
        return deAutoApp.contracts || await deAutoApp.loadContracts();
    }

    // Show loading state
    static showLoading(message = 'Processing...') {
        const loadingDiv = document.createElement('div');
        loadingDiv.id = 'loading-overlay';
        loadingDiv.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
        loadingDiv.innerHTML = `
            <div class="bg-background-dark p-6 rounded-lg border border-primary/20 text-center">
                <div class="spinner mx-auto mb-4"></div>
                <p class="text-white">${message}</p>
            </div>
        `;
        document.body.appendChild(loadingDiv);
    }

    static hideLoading() {
        const loadingDiv = document.getElementById('loading-overlay');
        if (loadingDiv) loadingDiv.remove();
    }

    // Mint car function
    static async mintCar(vin, make, model, year, tokenURI) {
        try {
            const contracts = await this.getContracts();
            if (!contracts) {
                throw new Error('Please connect your wallet first');
            }

            const { nft } = contracts;

            this.showLoading('Minting your car NFT...');

            // Check if user has enough ETH for gas
            const balance = await contracts.signer.getBalance();
            if (balance.lt(ethers.utils.parseEther('0.01'))) {
                throw new Error('Insufficient ETH for gas fees');
            }

            const tx = await nft.mintCar(
                deAutoApp.currentUser,
                tokenURI,
                vin,
                make,
                model,
                year
            );

            this.showLoading('Waiting for confirmation...');
            const receipt = await tx.wait();

            this.hideLoading();

            // Get the token ID from the event
            const mintEvent = receipt.events?.find(e => e.event === 'Transfer');
            const tokenId = mintEvent?.args?.tokenId;

            deAutoApp.showNotification('Car minted successfully!', 'success');

            // Reload relevant data
            if (deAutoApp.currentPage === 'my-garage') {
                await deAutoApp.loadMyGarage();
            }

            return { tx, tokenId };
        } catch (error) {
            this.hideLoading();
            console.error('Error minting car:', error);
            deAutoApp.showNotification('Error minting car: ' + error.message, 'error');
            throw error;
        }
    }

    // List car for sale
    static async listCar(tokenId, priceEther) {
        try {
            const contracts = await this.getContracts();
            if (!contracts) {
                throw new Error('Please connect your wallet first');
            }

            const { nft, market } = contracts;

            this.showLoading('Approving marketplace...');

            // 1. Check if already approved
            const approved = await nft.getApproved(tokenId);
            if (approved !== market.address) {
                const approveTx = await nft.approve(market.address, tokenId);
                await approveTx.wait();
            }

            this.showLoading('Listing car for sale...');

            // 2. List the car
            const tx = await market.listCar(tokenId, ethers.utils.parseEther(priceEther));
            await tx.wait();

            this.hideLoading();
            deAutoApp.showNotification("Car listed successfully!", 'success');

            // Reload listings
            if (deAutoApp.currentPage === 'marketplace') {
                await deAutoApp.loadMarketplace();
            }
            if (deAutoApp.currentPage === 'my-garage') {
                await deAutoApp.loadMyGarage();
            }

            return tx;
        } catch (error) {
            this.hideLoading();
            console.error('Error listing car:', error);
            deAutoApp.showNotification('Error listing car: ' + error.message, 'error');
            throw error;
        }
    }

    // Buy car
    static async buyCar(tokenId, priceEther) {
        try {
            const contracts = await this.getContracts();
            if (!contracts) {
                throw new Error('Please connect your wallet first');
            }

            const { market } = contracts;

            // Check if user has enough ETH
            const balance = await contracts.signer.getBalance();
            const price = ethers.utils.parseEther(priceEther);
            const gasEstimate = ethers.utils.parseEther('0.01'); // Estimate for gas

            if (balance.lt(price.add(gasEstimate))) {
                throw new Error('Insufficient ETH balance');
            }

            this.showLoading('Processing purchase...');

            const tx = await market.buyCar(tokenId, {
                value: price
            });

            this.showLoading('Waiting for confirmation...');
            await tx.wait();

            this.hideLoading();
            deAutoApp.showNotification("Car purchased successfully!", 'success');

            // Reload data
            if (deAutoApp.currentPage === 'marketplace') {
                await deAutoApp.loadMarketplace();
            }
            if (deAutoApp.currentPage === 'my-garage') {
                await deAutoApp.loadMyGarage();
            }

            return tx;
        } catch (error) {
            this.hideLoading();
            console.error('Error buying car:', error);
            deAutoApp.showNotification('Error buying car: ' + error.message, 'error');
            throw error;
        }
    }

    // Get user's owned cars
    static async getMyCars() {
        try {
            const contracts = await this.getContracts();
            if (!contracts || !deAutoApp.currentUser) return [];

            const { nft } = contracts;

            // Get balance of user
            const balance = await nft.balanceOf(deAutoApp.currentUser);
            const cars = [];

            // Get each token owned by user
            for (let i = 0; i < balance.toNumber(); i++) {
                try {
                    const tokenId = await nft.tokenOfOwnerByIndex(deAutoApp.currentUser, i);
                    const tokenURI = await nft.tokenURI(tokenId);

                    // Fetch metadata from IPFS/URI
                    let metadata = {};
                    try {
                        if (tokenURI.startsWith('http')) {
                            const response = await fetch(tokenURI);
                            metadata = await response.json();
                        }
                    } catch (metaError) {
                        console.warn('Could not fetch metadata for token', tokenId);
                    }

                    cars.push({
                        tokenId: tokenId.toString(),
                        name: metadata.name || `Car #${tokenId}`,
                        image: metadata.image || "https://via.placeholder.com/400x300?text=Car+NFT",
                        description: metadata.description || "",
                        attributes: metadata.attributes || [],
                        isListed: false // You'll need to check marketplace contract
                    });
                } catch (tokenError) {
                    console.warn('Error fetching token at index', i, tokenError);
                }
            }

            return cars;
        } catch (error) {
            console.error('Error getting my cars:', error);
            return [];
        }
    }

    // Get marketplace listings
    static async getListings() {
        try {
            const contracts = await this.getContracts();
            if (!contracts) return [];

            const { market, nft } = contracts;

            // This is a placeholder implementation
            // You'll need to implement based on your marketplace contract events or view functions

            // For now, return some sample data
            return [
                {
                    tokenId: "1",
                    name: "Cyberion GT-X 2049",
                    price: "45.5",
                    priceWei: ethers.utils.parseEther("45.5"),
                    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuAPUe3LcSfMaC-kMLthuGdS68LV6bVeXyXAIz_mfpURot0bRAFj2bkmCGy98o6nfXusgsRzu1c_90Ee6rWZNgvizlANQ72htldZ4dtXI0mb6ZTejOUOOQ7GE8UXP6vG4gTbPymXoiZBGy2jX7_C05CKURorcqWiQY40vNUPfGV-xCvdu5Cgg-PGqNvxxXjuIcdASmE_oryOrwoRIwbGOhGvWIwOMwnyGqSdKsZOts8mYNrq4n1_ApYadq6ZP-c1kYWt19Rd3WcWyJQ",
                    seller: "0x123...abc",
                    description: "A futuristic sports car with advanced AI capabilities"
                },
                {
                    tokenId: "2",
                    name: "Neuro-Lambo V12",
                    price: "120.0",
                    priceWei: ethers.utils.parseEther("120.0"),
                    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuBB1rJZNLBdqf_eDk27ROerSdQpajeiY31AmkFwzJgSAdSHufoIhJ6kbOvTx3lwv6KURG47-t6aS_r6TWCTU5lOfQL9pIy_AVmn6CAnNuKh_xch7FBSxobI4hbFkoOGbm_zYNKcWjQHTtjcKyaxMm-taAHRMJEgsBIbhzVi7ULqQVR3bAShcJxa-_kYlZzAJfTVWfqw2tRsFctNfoWOP8oAcz42rD8WCdd42aAP1Yk9rAS3iPyMznHhbsmVaD6P06QRc3AL1TAddbA",
                    seller: "0x456...def",
                    description: "Luxury supercar with neural interface technology"
                }
            ];
        } catch (error) {
            console.error('Error getting listings:', error);
            return [];
        }
    }

    // Remove listing
    static async removeListing(tokenId) {
        try {
            const contracts = await this.getContracts();
            if (!contracts) {
                throw new Error('Please connect your wallet first');
            }

            const { market } = contracts;

            this.showLoading('Removing listing...');

            const tx = await market.removeListing(tokenId);
            await tx.wait();

            this.hideLoading();
            deAutoApp.showNotification("Listing removed successfully!", 'success');

            // Reload data
            if (deAutoApp.currentPage === 'marketplace') {
                await deAutoApp.loadMarketplace();
            }
            if (deAutoApp.currentPage === 'my-garage') {
                await deAutoApp.loadMyGarage();
            }

            return tx;
        } catch (error) {
            this.hideLoading();
            console.error('Error removing listing:', error);
            deAutoApp.showNotification('Error removing listing: ' + error.message, 'error');
            throw error;
        }
    }
}

// Make ContractManager available globally
window.ContractManager = ContractManager;

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', async function () {
    await loadABIs();
    deAutoApp.init();
});