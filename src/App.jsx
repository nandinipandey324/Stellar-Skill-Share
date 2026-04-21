import { useState, useEffect } from "react";
import { useWallet } from "./context/WalletContext";
import WalletConnect from "./components/WalletConnect";
import ServiceBoard from "./components/ServiceBoard";
import OfferForm from "./components/OfferForm";
import { registerUser, getBalance, offerService, requestService } from "./utils/contract";
import "./App.css";

function short(addr) {
  if (!addr) return "";
  return addr.slice(0, 8) + "..." + addr.slice(-4);
}

export default function App() {
  const { publicKey, disconnect } = useWallet();
  const [tab, setTab] = useState("board");
  const [txStatus, setTxStatus] = useState(null);
  const [txMessage, setTxMessage] = useState("");
  const [lastTxHash, setLastTxHash] = useState(null);
  const [refreshOffers, setRefreshOffers] = useState(0);
  const [isRegistered, setIsRegistered] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [balance, setBalance] = useState(null);
  const [recordedCount, setRecordedCount] = useState(0);
  const [sentCount, setSentCount] = useState(0);
  const [txLog, setTxLog] = useState([
    { text: "Awaiting wallet connection...", active: false },
  ]);

  const CONTRACT_ID = import.meta.env.VITE_CONTRACT_ID || "";

  function addLog(text, active = false) {
    setTxLog(prev => [{ text, active }, ...prev].slice(0, 8));
  }

  async function refreshBalance() {
    if (!publicKey) return;
    try {
      const bal = await getBalance(publicKey);
      setBalance(bal);
    } catch (e) {
      console.error("Failed to fetch balance", e);
    }
  }

  useEffect(() => {
    if (!publicKey) {
      setIsRegistered(false);
      setBalance(null);
      setTxLog([{ text: "Awaiting wallet connection...", active: false }]);
      return;
    }
    addLog(`Node connected · ${short(publicKey)}`, false);
    refreshBalance();
    if (balance !== null) setIsRegistered(true);
  }, [publicKey]);

  async function handleRegister() {
    setRegistering(true);
    addLog("Initializing account on-chain...", true);
    try {
      await registerUser(publicKey);
      setIsRegistered(true);
      setRefreshOffers(n => n + 1);
      await refreshBalance();
      addLog("Account initialized · 5 credits allocated", true);
    } catch (err) {
      const msg = err?.message || "";
      if (msg.includes("Error(Contract, #1)") || msg.includes("already registered")) {
        setIsRegistered(true);
        refreshBalance();
        addLog("Account exists · credits active", false);
      } else {
        addLog("Init failed · " + msg.slice(0, 40), false);
      }
    } finally {
      setRegistering(false);
    }
  }

  async function handleOffer(data) {
    setTxStatus("loading");
    setTxMessage("Broadcasting offer...");
    addLog("Offer tx · awaiting signature...", true);
    try {
      await offerService(publicKey, data.description, data.hours);
      setTxStatus("success");
      setTxMessage("Offer broadcast confirmed.");
      setRecordedCount(n => n + 1);
      setRefreshOffers(n => n + 1);
      await refreshBalance();
      addLog(`Offer confirmed · "${data.description}"`, true);
      setTab("board");
    } catch (err) {
      setTxStatus("error");
      setTxMessage(err.message || "Broadcast failed");
      addLog("Offer failed · " + (err.message || "").slice(0, 40), false);
    } finally {
      setTimeout(() => setTxStatus(null), 5000);
    }
  }

  async function handleRequest(offer) {
    setTxStatus("loading");
    setTxMessage(`Executing "${offer.description}"...`);
    addLog(`Executing "${offer.description}"...`, true);
    try {
      const result = await requestService(publicKey, offer.id);
      const hash = result?.hash || result?.id || null;
      setLastTxHash(hash);
      setTxStatus("success");
      setTxMessage(`${offer.hours} credit${offer.hours !== 1 ? "s" : ""} transferred.`);
      setSentCount(n => n + 1);
      setRefreshOffers(n => n + 1);
      await refreshBalance();
      addLog(
        `Transferred ${offer.hours} credit${offer.hours !== 1 ? "s" : ""} → ${short(offer.provider)} · confirmed`,
        true
      );
    } catch (err) {
      setTxStatus("error");
      setTxMessage(err.message || "Execution failed");
      addLog("Tx failed · " + (err.message || "").slice(0, 40), false);
    } finally {
      setTimeout(() => setTxStatus(null), 5000);
    }
  }

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-dot" />
          <h1>SkillNet Protocol</h1>
        </div>
        <div className="header-right">
          {publicKey ? (
            <>
              <span className="header-pill network">● TESTNET</span>
              {CONTRACT_ID && (
                <span className="header-pill" title={CONTRACT_ID}>
                  {CONTRACT_ID.slice(0, 6)}…{CONTRACT_ID.slice(-4)}
                </span>
              )}
              <span className="header-pill">{short(publicKey)}</span>
              <button className="btn-disconnect" onClick={disconnect}>
                Disconnect
              </button>
            </>
          ) : null}
        </div>
      </header>

      {/* ── Dashboard ── */}
      <div className="dashboard">

        {/* Panel 1: Balance & Wallet */}
        <div className="panel">
          <div className="panel-label">Node Status</div>
          <div className="panel-body">
            <div className="balance-block">
              <span className="balance-token">Skill Credits</span>
              <span className="balance-amount">{balance ?? "—"}</span>
              <span className="balance-network">SkillNet · Stellar Testnet</span>
            </div>

            <div className="panel-label" style={{ padding: "0 0 8px", border: "none" }}>Node Info</div>
            <div className="info-section">
              <div className="info-row">
                <span className="info-label">Network</span>
                <span className="info-value accent">{publicKey ? "TESTNET" : "—"}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Node ID</span>
                <span className="info-value">{publicKey ? short(publicKey) : "—"}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Client</span>
                <span className="info-value">{publicKey ? "Freighter" : "—"}</span>
              </div>
            </div>

            {!publicKey && (
              <div style={{ marginTop: "12px" }}>
                <WalletConnect />
              </div>
            )}

            {publicKey && !isRegistered && (
              <div className="register-banner" style={{ marginTop: "12px" }}>
                <p>Node not initialized.<br />Initialize to receive <strong>5 skill credits</strong>.</p>
                <button className="btn-register" onClick={handleRegister} disabled={registering}>
                  {registering ? <><span className="spinner" /> Initializing...</> : "Initialize Node"}
                </button>
              </div>
            )}

            {CONTRACT_ID && (
              <>
                <div className="panel-label" style={{ padding: "12px 0 8px", border: "none" }}>Contract</div>
                <div className="contract-block">
                  <span className="contract-label">On-Chain Address</span>
                  <span className="contract-address">{CONTRACT_ID}</span>
                  <a
                    className="link-small"
                    href={`https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on Explorer →
                  </a>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Panel 2: Services */}
        <div className="panel">
          <div className="tab-bar">
            <button className={`tab-btn ${tab === "board" ? "active" : ""}`} onClick={() => setTab("board")}>
              Skill Market
            </button>
            <button className={`tab-btn ${tab === "offer" ? "active" : ""}`} onClick={() => setTab("offer")}>
              List a Skill
            </button>
          </div>

          {tab === "board" && (
            <ServiceBoard onRequest={handleRequest} refreshKey={refreshOffers} />
          )}

          {tab === "offer" && (
            <OfferForm onSubmit={handleOffer} />
          )}
        </div>

        {/* Panel 3: History */}
        <div className="panel" style={{ flexDirection: "column" }}>
          <div className="history-header">
            <div className="history-title">
              <div className="live-dot" />
              Chain Activity
            </div>
            <span className="record-count">{recordedCount} txns</span>
          </div>

          {txLog.filter(l => l.active).length === 0 ? (
            <div className="empty-history">// No activity yet</div>
          ) : (
            <div className="history-list">
              {txLog.filter(l => l.active).map((item, i) => (
                <div className="history-item" key={i}>
                  <div className="history-row">
                    <span className="history-badge">TX</span>
                    <span className="history-addresses">{item.text}</span>
                  </div>
                  {lastTxHash && i === 0 && (
                    <div className="history-sub">
                      Hash:&nbsp;
                      <a
                        href={`https://stellar.expert/explorer/testnet/tx/${lastTxHash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {lastTxHash.slice(0, 8)}…{lastTxHash.slice(-6)} →
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {txStatus && (
            <div style={{ padding: "0 16px 14px" }}>
              <div className={txStatus === "error" ? "toast-error" : "toast-confirmed"}>
                {txStatus === "loading" && <span className="spinner" />}
                {txStatus === "success" && "✓ "}
                {txStatus === "error" && "✕ "}
                <span>{txMessage}</span>
              </div>
            </div>
          )}
        </div>

        {/* Panel 4: Stats */}
        <div className="panel">
          <div className="panel-label">Metrics</div>
          <div className="panel-body">
            <div className="stats-grid">
              <div className="stat-cell">
                <span className="stat-number">{recordedCount}</span>
                <span className="stat-label">Confirmed</span>
              </div>
              <div className="stat-cell">
                <span className="stat-number">{sentCount}</span>
                <span className="stat-label">Executed</span>
              </div>
            </div>

            {lastTxHash && (
              <>
                <div className="panel-label" style={{ padding: "0 0 8px", border: "none" }}>Last Block</div>
                <div className="status-block">
                  <div className="status-indicator">
                    <div className="status-dot-confirmed" />
                    confirmed
                  </div>
                  <span className="status-hash">{lastTxHash}</span>
                  <a
                    className="link-small"
                    href={`https://stellar.expert/explorer/testnet/tx/${lastTxHash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on Explorer →
                  </a>
                </div>
              </>
            )}

            <div className="panel-label" style={{ padding: "0 0 8px", border: "none" }}>Event Log</div>
            <div className="tx-log">
              {txLog.map((item, i) => (
                <div className="log-item" key={i}>
                  <div className={`log-dot ${item.active ? "active" : ""}`} />
                  <span className="log-text">{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}