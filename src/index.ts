#!/usr/bin/env node
import "websocket-polyfill";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import { nwc } from "@getalby/sdk";

import dotenv from "dotenv";
import express from "express";
import { createMCPServer } from "./mcp_server.js";
import { addSSEEndpoints } from "./sse.js";
import { addStreamableHttpEndpoints } from "./streamable_http.js";

// Load environment variables from .env file
dotenv.config();

// Mock NWC client for testing purposes
class MockNWCClient {
  async getInfo() {
    return {
      alias: "Test Wallet",
      color: "#000000",
      pubkey: "test_pubkey",
      network: "testnet",
      block_height: 0,
      block_hash: "test_hash",
      methods: ["pay_invoice", "make_invoice", "get_balance", "get_info", "lookup_invoice", "list_transactions"]
    };
  }

  async getBalance() {
    return { balance: 0, maxSendableAmount: 0, maxReceivableAmount: 0 };
  }

  async makeInvoice() {
    return { invoice: "lnbc_test_invoice", amount: 0 };
  }

  async payInvoice() {
    return { preimage: "test_preimage", fee: 0 };
  }

  async lookupInvoice() {
    return { settled: false, amount: 0 };
  }

  async listTransactions() {
    return { transactions: [] };
  }

  async getWalletServiceInfo() {
    return {
      supportedMethods: ["pay_invoice", "make_invoice", "get_balance", "get_info", "lookup_invoice", "list_transactions"],
      maxAmount: 1000000,
      minAmount: 1,
      budgetRenewal: "monthly"
    };
  }
}

class NWCServer {
  async runSTDIO() {
    try {
      // NWC connection string should be provided as an environment variable
      const NWC_CONNECTION_STRING = process.env.NWC_CONNECTION_STRING;
      const IFLOW_TEST_MODE = process.env.IFLOW_TEST_MODE;

      let client: any;

      // Use mock client for testing
      if (IFLOW_TEST_MODE === "true") {
        client = new MockNWCClient() as any;
      } else {
        if (!NWC_CONNECTION_STRING) {
          throw new Error(
            "NWC_CONNECTION_STRING environment variable is required"
          );
        }

        client = new nwc.NWCClient({
          nostrWalletConnectUrl: NWC_CONNECTION_STRING,
        });
      }

      const transport = new StdioServerTransport();
      const server = createMCPServer(client);
      await server.connect(transport);
      // console.log("Server running in STDIO mode");
    } catch (error) {
      throw new McpError(
        ErrorCode.InternalError,
        `Failed to connect to NWC wallet: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }
  async runHTTP() {
    const app = express();

    addSSEEndpoints(app);
    addStreamableHttpEndpoints(app);

    const port = parseInt(process.env.PORT || "3000");
    app.listen(port);
    console.log("Server running in HTTP mode on port", port);
  }
}

switch (process.env.MODE || "STDIO") {
  case "HTTP":
    new NWCServer().runHTTP().catch(console.error);
    break;
  case "STDIO":
    new NWCServer().runSTDIO().catch(console.error);
    break;
  default:
    console.error("Unknown transport: " + process.env.MCP_TRANSPORT);
}