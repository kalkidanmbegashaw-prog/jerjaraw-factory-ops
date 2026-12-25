"use client";

import { useCallback, useEffect, useState } from "react";

type StaffMember = {
  id: string;
  fullName: string;
  phone: string;
  role: "owner" | "accountant" | "supervisor" | "storekeeper";
  isActive: boolean;
  createdAt?: string;
};

const API = process.env.NEXT_PUBLIC_API_URL;

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}`,
  };
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+2519");
  const [role, setRole] = useState<StaffMember["role"]>("supervisor");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);

  const loadStaff = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`${API}/api/v1/auth/staff`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Failed to load staff (${res.status}). Owner login required.`);
      const json = await res.json();
      setStaff(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load staff");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/v1/auth/staff`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          role,
          pin: pin.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to create staff (${res.status})`);
      setFullName("");
      setPhone("+2519");
      setPin("");
      setNotice(`Account created for ${json.data.fullName} (${json.data.role}).`);
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create staff");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(member: StaffMember) {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API}/api/v1/auth/staff/${member.id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to update status (${res.status})`);
      setNotice(`${member.fullName} is now ${!member.isActive ? "Active" : "Disabled"}.`);
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  return (
    <main className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Staff &amp; Floor Access</h1>
        <p className="text-sm text-slate-500">
          Create Phone + PIN logins for supervisors, storekeepers, and accountants.
        </p>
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

      <form onSubmit={handleCreate} className="bg-white border rounded-xl p-5 space-y-4">
        <h2 className="font-semibold">Add Staff Member</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="e.g. Samuel Tadesse"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Role</label>
            <select
              className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffMember["role"])}
            >
              <option value="supervisor">Supervisor (Shift Runs)</option>
              <option value="storekeeper">Storekeeper (Stock In/Out)</option>
              <option value="accountant">Accountant (Ledger &amp; Reports)</option>
              <option value="owner">Owner (Full Access)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Login PIN (4+ digits)</label>
            <input
              type="password"
              minLength={4}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="e.g. 482910"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "Creating..." : "+ Create Staff Account"}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Loading staff...</p>
      ) : (
        <div className="bg-white border rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-xs text-slate-500">
                <th className="p-3">Name</th>
                <th className="p-3">Phone</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">{m.fullName}</td>
                  <td className="p-3 font-mono text-xs">{m.phone}</td>
                  <td className="p-3 capitalize">{m.role}</td>
                  <td className="p-3">
                    {m.isActive ? (
                      <span className="px-2 py-1 rounded bg-green-100 text-green-700 text-xs font-medium">
                        Active
                      </span>
                    ) : (
                      <span className="px-2 py-1 rounded bg-slate-200 text-slate-600 text-xs font-medium">
                        Disabled
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {m.role !== "owner" && (
                      <button
                        onClick={() => toggleStatus(m)}
                        className={`text-xs font-semibold px-3 py-1 rounded border ${
                          m.isActive
                            ? "border-red-200 text-red-700 hover:bg-red-50"
                            : "border-green-200 text-green-700 hover:bg-green-50"
                        }`}
                      >
                        {m.isActive ? "Disable" : "Re-enable"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
