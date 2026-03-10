const axios = require('axios');

class RpcClient {
    constructor(user, pass, host, port) {
        this.url = `http://${user}:${pass}@${host}:${port}`;
        this.client = axios.create({
            timeout: 5000,
            httpAgent: new (require('http').Agent)({ keepAlive: true }),
        });
    }

    async call(method, params = []) {
        try {
            const response = await this.client.post(this.url, {
                jsonrpc: '1.0',
                id: 'millenium-pool',
                method: method,
                params: params
            });
            return response.data.result;
        } catch (error) {
            console.error(`RPC Error (${method}):`, error.response?.data || error.message);
            return null;
        }
    }

    // Crucial: We request 'segwit' rules even if not using them, 
    // as most modern nodes require it for getblocktemplate.
    async getBlockTemplate() {
        return this.call('getblocktemplate', [{ rules: ['segwit'] }]);
    }

    async submitBlock(blockHex) {
        return this.call('submitblock', [blockHex]);
    }
}

module.exports = RpcClient;