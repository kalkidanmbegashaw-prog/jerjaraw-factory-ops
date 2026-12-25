"use client";

import { useCallback, useEffect, useState } from "react";

type PartySummary = {
  id: string;
  name: string;
  partyType: "customer" | "supplier" | "both";
  phone: string | null;
  creditLimit: number;
  netBalance: number;
  status: "receivable" | "payable" | "settled";
};

type LedgerEntry = {
  id: string;
  entryType: "invoice" | "purchase_bill" | "payment_received" | "payment_made";
  amount: number;
  referenceNo: string | null;
  entryDate: string;
  notes: string | null;
};

type PartyLedgerDetail = {
  party: { id: string; name: string; partyType: string; phone: string | null; address: string | null };
  netBalance: number;
  entries: LedgerEntry[];
};

const API = process.env.NEXT_PUBLIC_API_URL;

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}`,
  };
}

export default function LedgerPage() {
  const [parties, setParties] = useState<PartySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PartyLedgerDetail | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add Party form
  const [showAddParty, setShowAddParty] = useState(false);
  const [pName, setPName] = useState("");
  const [pType, setPType] = useState<"customer" | "supplier" | "both">("customer");
  const [pPhone, setPPhone] = useState("");
  const [pAddress, setPAddress] = useState("");
  const [pCredit, setPCredit] = useState("500000");
  const [savingParty, setSavingParty] = useState(false);

  // Add Entry form
  const [entryType, setEntryType] = useState<LedgerEntry["entryType"]>("invoice");
  const [amount, setAmount] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [savingEntry, setSavingEntry] = useState(false);

  const loadParties = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`${API}/api/v1/parties`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`Failed to load parties (${res.status}). Owner or Accountant role required.`);
      const json = await res.json();
      setParties(json.data);
      if (json.data.length > 0 && !selectedId) {
        setSelectedId(json.data[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (partyId: string) => {
    try {
      const res = await fetch(`${API}/api/v1/parties/${partyId}/ledger`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Failed to load statement (${res.status})`);
      const json = await res.json();
      setDetail(json.data);
      setEntryType(json.data.party.partyType === "supplier" ? "purchase_bill" : "invoice");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load statement");
    }
  }, []);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function handleAddParty(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingParty(true);
    try {
      const res = await fetch(`${API}/api/v1/parties`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          name: pName.trim(),
          partyType: pType,
          ...(pPhone.trim() ? { phone: pPhone.trim() } : {}),
          ...(pAddress.trim() ? { address: pAddress.trim() } : {}),
          creditLimit: Number(pCredit) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to add party (${res.status})`);
      setPName("");
      setPPhone("");
      setPAddress("");
      setShowAddParty(false);
      setNotice(`Added "${json.data.name}".`);
      setSelectedId(json.data.id);
      await loadParties();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add party");
    } finally {
      setSavingParty(false);
    }
  }

  async function handleAddEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setError(null);
    setNotice(null);
    setSavingEntry(true);
    try {
      const res = await fetch(`${API}/api/v1/parties/${selectedId}/entries`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          clientRequestId: crypto.randomUUID(),
          entryType,
          amount: Number(amount),
          ...(referenceNo.trim() ? { referenceNo: referenceNo.trim() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to record entry (${res.status})`);
      setAmount("");
      setReferenceNo("");
      setNotes("");
      setNotice("Ledger entry recorded.");
      await Promise.all([loadParties(), loadDetail(selectedId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record entry");
    } finally {
      setSavingEntry(false);
    }
  }

  const totalReceivable = parties
    .filter((p) => p.netBalance > 0)
    .reduce((s, p) => s + p.netBalance, 0);
  const totalPayable = parties
    .filter((p) => p.netBalance < 0)
    .reduce((s, p) => s + Math.abs(p.netBalance), 0);
  const filteredParties =
    filter === "all" ? parties : parties.filter((p) => p.partyType === filter);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Party Ledger (Customers &amp; Suppliers)</h1>
          <p className="text-sm text-slate-500">
            Track invoices, supplier bills, and cash collections in ETB.
          </p>
        </div>
        <button
          onClick={() => setShowAddParty((v) => !v)}
          className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800"
        >
          {showAddParty ? "Close Form" : "+ Add Customer / Supplier"}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Receivables (Owed to Factory)</p>
          <p className="text-xl font-bold text-green-700 mt-1">
            {totalReceivable.toLocaleString()} ETB
          </p>
        </div>
        <div className="bg-white border rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Payables (Factory Owes)</p>
          <p className="text-xl font-bold text-red-600 mt-1">
            {totalPayable.toLocaleString()} ETB
          </p>
        </div>
        <div className="bg-white border rounded-lg p-4">
          <p className="text-xs text-slate-500">Net Position</p>
          <p className="text-xl font-bold mt-1">
            {(totalReceivable - totalPayable).toLocaleString()} ETB
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3 rounded-lg">
          {notice}
        </div>
      )}

      {showAddParty && (
        <form onSubmit={handleAddParty} className="bg-white border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold">Add Customer or Supplier</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Business Name</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. Bole Building Materials PLC"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Type</label>
              <select
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                value={pType}
                onChange={(e) => setPType(e.target.value as PartySummary["partyType"])}
              >
                <option value="customer">Customer</option>
                <option value="supplier">Supplier</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="+251..."
                value={pPhone}
                onChange={(e) => setPPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Addis Ababa"
                value={pAddress}
                onChange={(e) => setPAddress(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Credit Limit (ETB)</label>
              <input
                type="number"
                min="0"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                value={pCredit}
                onChange={(e) => setPCredit(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddParty(false)}
              className="px-4 py-2 text-sm border rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingParty}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {savingParty ? "Saving..." : "Save Party"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading ledger...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Party List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex gap-2">
              {["all", "customer", "supplier"].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border capitalize ${
                    filter === f
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="bg-white border rounded-xl divide-y overflow-hidden">
              {filteredParties.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    selectedId === p.id ? "bg-slate-100" : ""
                  }`}
                >
                  <div>
                    <p className="font-medium text-sm">{p.name}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      {p.partyType} {p.phone ? `· ${p.phone}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-sm font-bold ${
                        p.netBalance > 0
                          ? "text-green-700"
                          : p.netBalance < 0
                          ? "text-red-600"
                          : "text-slate-500"
                      }`}
                    >
                      {Math.abs(p.netBalance).toLocaleString()} ETB
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize">{p.status}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Statement + Add Entry */}
          <div className="lg:col-span-7 space-y-4">
            {detail ? (
              <>
                <div className="bg-white border rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">{detail.party.name}</h2>
                      <p className="text-xs text-slate-500">
                        {detail.party.address ?? "No address"} &middot; {detail.party.phone ?? "No phone"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Current Balance</p>
                      <p
                        className={`text-lg font-bold ${
                          detail.netBalance > 0
                            ? "text-green-700"
                            : detail.netBalance < 0
                            ? "text-red-600"
                            : ""
                        }`}
                      >
                        {detail.netBalance.toLocaleString()} ETB
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddEntry}
                    className="border-t pt-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold mb-1">Entry Type</label>
                      <select
                        className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                        value={entryType}
                        onChange={(e) => setEntryType(e.target.value as LedgerEntry["entryType"])}
                      >
                        <option value="invoice">Sales Invoice (+ Receivable)</option>
                        <option value="payment_received">Payment Received (- Receivable)</option>
                        <option value="purchase_bill">Supplier Bill (- Payable)</option>
                        <option value="payment_made">Payment Made (+ Reduces Payable)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Amount (ETB)</label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        className="w-full border rounded-lg px-3 py-2 text-sm"
                        placeholder="e.g. 50000"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Reference No</label>
                      <input
                        className="w-full border rounded-lg px-3 py-2 text-sm"
                        placeholder="INV-2026-104 / RCPT-045"
                        value={referenceNo}
                        onChange={(e) => setReferenceNo(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Notes</label>
                      <input
                        className="w-full border rounded-lg px-3 py-2 text-sm"
                        placeholder="Bank transfer / batch details"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingEntry}
                        className="bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-800 disabled:opacity-50"
                      >
                        {savingEntry ? "Recording..." : "+ Record Ledger Entry"}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="bg-white border rounded-xl overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b bg-slate-50 text-xs text-slate-500">
                        <th className="p-3">Date</th>
                        <th className="p-3">Type</th>
                        <th className="p-3">Ref / Notes</th>
                        <th className="p-3 text-right">Amount (ETB)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.entries.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-slate-500">
                            No ledger entries yet for this party.
                          </td>
                        </tr>
                      ) : (
                        detail.entries.map((entry) => (
                          <tr key={entry.id} className="border-b last:border-0">
                            <td className="p-3 text-xs text-slate-600">{entry.entryDate}</td>
                            <td className="p-3 capitalize text-xs font-medium">
                              {entry.entryType.replace("_", " ")}
                            </td>
                            <td className="p-3 text-xs">
                              {entry.referenceNo && (
                                <span className="font-mono font-semibold mr-2">
                                  {entry.referenceNo}
                                </span>
                              )}
                              <span className="text-slate-600">{entry.notes}</span>
                            </td>
                            <td
                              className={`p-3 text-right font-semibold ${
                                entry.amount > 0 ? "text-green-700" : "text-red-600"
                              }`}
                            >
                              {entry.amount > 0 ? "+" : ""}
                              {entry.amount.toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="bg-white border rounded-xl p-8 text-center text-slate-500">
                Select a customer or supplier on the left to view their statement.
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
