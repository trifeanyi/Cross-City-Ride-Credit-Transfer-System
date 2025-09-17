import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_AMOUNT = 101;
const ERR_INVALID_SERVICE = 102;
const ERR_INVALID_RECIPIENT = 105;
const ERR_TRANSFER_NOT_FOUND = 107;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_FEE = 110;
const ERR_TRANSFER_NOT_PENDING = 112;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_MAX_TRANSFERS_EXCEEDED = 114;
const ERR_INVALID_CITY = 115;
const ERR_INVALID_CURRENCY = 116;
const ERR_INVALID_ORACLE = 118;
const ERR_INVALID_ESCROW = 119;
const ERR_INVALID_TOKEN = 120;

interface Transfer {
  sender: string;
  receiver: string;
  amount: number;
  sourceService: string;
  targetService: string;
  sourceCity: string;
  targetCity: string;
  timestamp: number;
  status: boolean;
  convertedAmount: number;
  currency: string;
}

interface TransferUpdate {
  updateAmount: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class CreditTransferMock {
  state: {
    nextTransferId: number;
    maxTransfers: number;
    transferFee: number;
    admin: string;
    authorityContract: string | null;
    oracleContract: string | null;
    escrowContract: string | null;
    tokenContract: string | null;
    transfers: Map<number, Transfer>;
    transfersBySender: Map<string, number[]>;
    transferUpdates: Map<number, TransferUpdate>;
  } = {
    nextTransferId: 0,
    maxTransfers: 10000,
    transferFee: 100,
    admin: "ST1ADMIN",
    authorityContract: null,
    oracleContract: null,
    escrowContract: null,
    tokenContract: null,
    transfers: new Map(),
    transfersBySender: new Map(),
    transferUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1SENDER";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextTransferId: 0,
      maxTransfers: 10000,
      transferFee: 100,
      admin: "ST1ADMIN",
      authorityContract: null,
      oracleContract: null,
      escrowContract: null,
      tokenContract: null,
      transfers: new Map(),
      transfersBySender: new Map(),
      transferUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1SENDER";
    this.stxTransfers = [];
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setOracleContract(contractPrincipal: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    this.state.oracleContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setEscrowContract(contractPrincipal: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    this.state.escrowContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setTokenContract(contractPrincipal: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    this.state.tokenContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxTransfers(newMax: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxTransfers = newMax;
    return { ok: true, value: true };
  }

  setTransferFee(newFee: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (newFee < 0) return { ok: false, value: false };
    this.state.transferFee = newFee;
    return { ok: true, value: true };
  }

  initiateTransfer(
    amount: number,
    receiver: string,
    sourceService: string,
    targetService: string,
    sourceCity: string,
    targetCity: string,
    currency: string
  ): Result<number> {
    if (this.state.nextTransferId >= this.state.maxTransfers) return { ok: false, value: ERR_MAX_TRANSFERS_EXCEEDED };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (receiver === this.caller) return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (!sourceService || sourceService.length > 50) return { ok: false, value: ERR_INVALID_SERVICE };
    if (!targetService || targetService.length > 50) return { ok: false, value: ERR_INVALID_SERVICE };
    if (!sourceCity || sourceCity.length > 50) return { ok: false, value: ERR_INVALID_CITY };
    if (!targetCity || targetCity.length > 50) return { ok: false, value: ERR_INVALID_CITY };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    if (!this.state.oracleContract) return { ok: false, value: ERR_INVALID_ORACLE };
    if (!this.state.escrowContract) return { ok: false, value: ERR_INVALID_ESCROW };
    if (!this.state.tokenContract) return { ok: false, value: ERR_INVALID_TOKEN };

    this.stxTransfers.push({ amount: this.state.transferFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextTransferId;
    const transfer: Transfer = {
      sender: this.caller,
      receiver,
      amount,
      sourceService,
      targetService,
      sourceCity,
      targetCity,
      timestamp: this.blockHeight,
      status: false,
      convertedAmount: amount + 100,
      currency,
    };
    this.state.transfers.set(id, transfer);
    const senderTransfers = this.state.transfersBySender.get(this.caller) || [];
    senderTransfers.push(id);
    this.state.transfersBySender.set(this.caller, senderTransfers);
    this.state.nextTransferId++;
    return { ok: true, value: id };
  }

  getTransfer(id: number): Transfer | null {
    return this.state.transfers.get(id) || null;
  }

  completeTransfer(transferId: number): Result<boolean> {
    const transfer = this.state.transfers.get(transferId);
    if (!transfer) return { ok: false, value: false };
    if (transfer.sender !== this.caller) return { ok: false, value: false };
    if (transfer.status) return { ok: false, value: false };
    const updated: Transfer = {
      ...transfer,
      status: true,
      timestamp: this.blockHeight,
    };
    this.state.transfers.set(transferId, updated);
    return { ok: true, value: true };
  }

  updateTransferAmount(transferId: number, newAmount: number): Result<boolean> {
    const transfer = this.state.transfers.get(transferId);
    if (!transfer) return { ok: false, value: false };
    if (transfer.sender !== this.caller) return { ok: false, value: false };
    if (newAmount <= 0) return { ok: false, value: false };
    const updated: Transfer = {
      ...transfer,
      amount: newAmount,
      timestamp: this.blockHeight,
    };
    this.state.transfers.set(transferId, updated);
    this.state.transferUpdates.set(transferId, {
      updateAmount: newAmount,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getTransferCount(): Result<number> {
    return { ok: true, value: this.state.nextTransferId };
  }
}

describe("CreditTransfer", () => {
  let contract: CreditTransferMock;

  beforeEach(() => {
    contract = new CreditTransferMock();
    contract.reset();
  });
  it("rejects transfer with invalid amount", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    const result = contract.initiateTransfer(
      0,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "NYC",
      "LA",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("rejects transfer without authority contract", () => {
    const result = contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "NYC",
      "LA",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects transfer with invalid service", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    const result = contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "",
      "Lyft",
      "NYC",
      "LA",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SERVICE);
  });

  it("rejects transfer with invalid city", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    const result = contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "",
      "LA",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CITY);
  });

  it("rejects transfer with invalid currency", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    const result = contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "NYC",
      "LA",
      "INVALID"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CURRENCY);
  });
  it("rejects complete for non-existent transfer", () => {
    const result = contract.completeTransfer(99);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects complete by non-sender", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "NYC",
      "LA",
      "STX"
    );
    contract.caller = "ST3FAKE";
    const result = contract.completeTransfer(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update for non-existent transfer", () => {
    const result = contract.updateTransferAmount(99, 600);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-sender", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setOracleContract("ST3ORACLE");
    contract.setEscrowContract("ST4ESCROW");
    contract.setTokenContract("ST5TOKEN");
    contract.initiateTransfer(
      500,
      "ST2RECEIVER",
      "Uber",
      "Lyft",
      "NYC",
      "LA",
      "STX"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateTransferAmount(0, 600);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets transfer fee successfully", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setTransferFee(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.transferFee).toBe(200);
  });

  it("rejects transfer fee change by non-admin", () => {
    const result = contract.setTransferFee(200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("parses transfer parameters with Clarity types", () => {
    const amount = uintCV(500);
    const receiver = principalCV("ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM");
    const sourceService = stringUtf8CV("Uber");
    expect(amount.value).toEqual(BigInt(500));
    expect(receiver.value).toBe("ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM");
    expect(sourceService.value).toBe("Uber");
  });

  it("sets oracle contract successfully", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setOracleContract("ST3ORACLE");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.oracleContract).toBe("ST3ORACLE");
  });

  it("rejects invalid oracle contract", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setOracleContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});