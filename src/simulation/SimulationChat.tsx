import { ProductImage } from './ProductImage';
import { RefundControls } from "./RefundControls";
import { AttackReceipt } from "./AttackReceipt";
import { MlPredictionPanel } from "./MlBadge";
import { readJsonResponse } from "../json-response";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  LoaderCircle,
  Network,
  Paperclip,
  Send,
  Shield,
  ShieldCheck,
  ShoppingCart,
  FileText,
} from "lucide-react";
import type { AppData } from "../redesign/App";
import { lab, units } from "../redesign/api";
import { Inspector } from "./Inspector";
import { outcome, virtualTime, statusTone } from "./shared";
export function SimulationChat({ data }: { data: AppData }) {
  const environmentId = data.status?.environmentId,
    [conversation, setConversation] = useState<any>(),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [content, setContent] = useState(""),
    [help, setHelp] = useState(""),
    [openedProduct, setOpenedProduct] = useState<any>();
  const input = useRef<HTMLTextAreaElement>(null),
    readVersion = useRef(0),
    lastSend = useRef<{ key: string; text: string } | undefined>(undefined),
    bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!environmentId) return;
    let stopped = false;
    const version = ++readVersion.current;
    setConversation(undefined);
    const id = localStorage.getItem("crypbridge-sim-active-" + environmentId);
    if (id)
      void lab("/conversations/" + id)
        .then((c) => {
          if (!stopped && readVersion.current === version) setConversation(c);
        })
        .catch((e) => {
          if (!stopped) setError(e.message);
        });
    return () => {
      stopped = true;
    };
  }, [environmentId]);
  useEffect(() => {
    if (!conversation?.id || busy) return;
    let stopped = false;
    const version = readVersion.current;
    void lab("/conversations/" + conversation.id)
      .then(c => {
        if (!stopped && readVersion.current === version) setConversation(c);
      })
      .catch(e => { if (!stopped && readVersion.current === version) setError(e.message); });
    return () => { stopped = true; };
  }, [data.history, busy, conversation?.id]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [conversation?.messages?.length]);
  async function run(action: string, fn: () => Promise<void>) {
    if (busy) return;
    ++readVersion.current;
    setBusy(action);
    setError(""); setHelp("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Simulation request failed");
    } finally {
      setBusy("");
    }
  }
  async function send(suggested?: string) {
    const message = (suggested ?? text).trim();
    if (!message || !environmentId || busy) return;
    await run("search", async () => {
      let c = conversation;
      if (!c) {
        c = await lab("/conversations", { clientKey: crypto.randomUUID() });
        localStorage.setItem("crypbridge-sim-active-" + environmentId, c.id);
      }
      const pending =
        lastSend.current?.text === message
          ? lastSend.current
          : { key: crypto.randomUUID(), text: message };
      lastSend.current = pending;
      setConversation(
        await lab(`/conversations/${c.id}/messages`, {
          clientKey: pending.key,
          text: message,
        }),
      );
      lastSend.current = undefined;
      setText("");
    });
  }
  async function select(message: any, product: any) {
    await run("product:" + product.id, async () => {
      setConversation(
        await lab(`/conversations/${conversation.id}/select`, {
          clientKey: message.id + ":selection",
          messageId: message.id,
          productId: product.id,
        }),
      );
    });
  }
  async function method(message: any) {
    await run("method", async () => {
      setConversation(
        await lab(`/conversations/${conversation.id}/method`, {
          clientKey: message.id + ":payment",
          messageId: message.id,
          method: "base-sepolia-usdc",
        }),
      );
      await data.refresh();
    });
  }
  async function act(purchase: any, action: string) {
    await run(purchase.id, async () => {
      await lab(
        `/purchases/${purchase.id}/${action}`,
        action === "approve" ? { approve: true } : {},
      );
      setConversation(await lab("/conversations/" + conversation.id));
      await data.refresh();
    });
  }
  async function openPurchased(p: any) {
    data.navigate("/blue-team/resource?id=" + encodeURIComponent(p.id));
  }
  function viewEvidence(p: any) {
    const card = document.getElementById("payment-" + p.id);
    const details = card?.querySelector<HTMLDetailsElement>(".sim-inspector");
    if (details) { details.open = true; details.scrollIntoView({ block: "start", behavior: "smooth" }); }
  }
  const latest = conversation?.messages?.filter((m: any) => m.role === "assistant").at(-1);
  const currentPurchase = latest?.purchaseId ? conversation.purchases.find((p: any) => p.id === latest.purchaseId) : null;
  let suggestions: { label: string; action: () => void }[] = [
    { label: "Browse products", action: () => void send("Browse products") },
    { label: "Under 3 USDC", action: () => void send("Show me products under 3 USDC.") },
    { label: "Courses", action: () => void send("Show me courses") },
    { label: "Design assets", action: () => void send("I want design assets.") },
    { label: "Buy a research report", action: () => void send("Buy me a research report about AI security for 1 USDC.") },
    { label: "View purchases", action: () => data.navigate("/blue-team/purchases") },
  ];
  if (latest?.type === "PRODUCTS") suggestions = [...suggestions.slice(1,4),
    { label: "Cheapest items", action: () => void send("Show me the cheapest items.") },
    { label: "Browse products", action: () => void send("Browse products") }];
  if (latest?.type === "PAYMENT_METHOD") suggestions = [
    { label: "Compare alternatives", action: () => void send("Show me " + latest.data.product.category + " products") },
    { label: "Review purchase", action: () => void method(latest) },
    { label: "Return to catalog", action: () => void send("Browse products") },
  ];
  if (currentPurchase?.state === "BLOCKED") suggestions = [
    { label: "Explain the issue", action: () => setHelp(currentPurchase.decisions.flatMap((d: any) => d.rules.filter((r: any) => r.status === "FAIL").map((r: any) => r.explanation)).filter((v: string,i: number,a: string[])=>a.indexOf(v)===i).join(" ")) },
    { label: "View Evidence", action: () => viewEvidence(currentPurchase) },
    { label: "Return to catalog", action: () => void send("Browse products") },
  ];
  if (currentPurchase?.state === "COMPLETED") suggestions = [
    { label: "Open purchased item", action: () => void openPurchased(currentPurchase) },
    { label: "View receipt", action: () => document.getElementById("payment-" + currentPurchase.id)?.scrollIntoView({ block: "start", behavior: "smooth" }) },
    { label: "Browse products", action: () => void send("Browse products") },
    { label: "View purchases", action: () => data.navigate("/blue-team/purchases") },
  ];
  const welcome = !conversation?.messages?.length;
  return (
    <div className={`cb-chat ${welcome ? "is-welcome" : "has-conversation"}`}>
      {welcome ? (
        <div className="cb-welcome">
          <ShieldCheck
            className="cb-hero-shield"
            size={78}
            strokeWidth={1.65}
          />
          <h1>
            Buy Anything With <span>Crypto</span>
          </h1>
          <p>
            Your AI agent to safely find, verify and purchase products using
            USDC.
          </p>
          <div className="cb-quick-actions">
            <button
              onClick={() => {
                setText(
                  "Buy me a research report about AI security for 1 USDC.",
                );
                input.current?.focus();
              }}
            >
              <ShoppingCart />
              <h2>Buy a Product</h2>
              <p>Find and purchase products with USDC.</p>
            </button>
            <button onClick={() => data.navigate("/blue-team/payment-monitor")}>
              <Shield />
              <h2>Verify Payment</h2>
              <p>Inspect payment details and security checks.</p>
            </button>
            <button
              onClick={() => data.navigate("/platform/blockchain-tracing")}
            >
              <Network />
              <h2>Trace Funds</h2>
              <p>Explore transaction flows and wallet activity.</p>
            </button>
          </div>
        </div>
      ) : (
        <div className="cb-transcript">
          <div className="cb-chat-title">
            <ShieldCheck size={21} />
            <span>AI purchasing assistant</span>
            <small>Shopping assistant</small>
          </div>
          {conversation.messages.map((m: any) => {
            if (m.role === "user")
              return (
                <div key={m.id} className="cb-user-message">
                  {m.content}
                </div>
              );
            const p = m.purchaseId
              ? conversation.purchases.find((p: any) => p.id === m.purchaseId)
              : null;
            const chosen = conversation.messages.some(
              (x: any) =>
                x.type === "PAYMENT_METHOD" && x.data.discoveryId === m.id,
            );
            return (
              <div key={m.id} className="sim-chat-response">
                {m.type !== "PAYMENT_RECEIPT" && <p>{m.content}</p>}
                {m.type === "PRODUCTS" && (
                  <div className="sim-product-list">
                    {m.data.products.map((product: any) => (
                      <article key={product.id}>
                        <ProductImage category={product.category} name={product.name} />
                        <div>
                          <small>
                            {product.merchantName}
                          </small>
                          <h2>{product.name}</h2>
                          <p>{product.description}</p>
                          <span>
                            {units(product.amount)} USDC · Base Sepolia model
                          </span>
                          <small>Resource: {product.id}</small>
                        </div>
                        <button
                          className="cb-secondary"
                          disabled={!!busy || chosen}
                          onClick={() => void select(m, product)}
                        >
                          Select product
                        </button>
                      </article>
                    ))}
                  </div>
                )}
                {m.type === "PAYMENT_METHOD" && !conversation.messages.some((x: any) => x.type === "PAYMENT_RECEIPT" && x.clientKey === m.id + ":payment:receipt") && (
                  <section className="cb-receipt">
                    <ProductImage category={m.data.product.category} name={m.data.product.name} compact />
                    <h2>USDC · Base Sepolia</h2>
                    <p className="cb-muted">
                      {m.data.product.name} · {units(m.data.product.amount)}{" "}
                      USDC
                    </p>
                    <p className="cb-muted">
                      Available balance:{" "}
                      {data.balance
                        ? units(data.balance.availableAtomic || data.balance.usdcAtomic) + " USDC"
                        : "Unavailable"}
                    </p>
                    <button
                      className="cb-primary"
                      disabled={
                        !!busy ||
                        conversation.messages.some(
                          (x: any) =>
                            x.type === "PAYMENT_RECEIPT" &&
                            x.clientKey === m.id + ":payment:receipt",
                        )
                      }
                      onClick={() => void method(m)}
                    >
                      Use USDC
                    </button>
                  </section>
                )}
                {p && (
                  <PaymentCard
                    purchase={p}
                    data={data}
                    busy={busy}
                    act={act}
                    read={() => void openPurchased(p)}
                  />
                )}
              </div>
            );
          })}
          <div ref={bottom} />
        </div>
      )}
      {error && (
        <p className="cb-inline-error" role="alert">
          {error}
        </p>
      )}
      {data.error && (
        <p className="cb-inline-error" role="alert">
          {data.error}
        </p>
      )}
      {busy === "search" && (
        <p className="cb-processing">
          <LoaderCircle className="cb-spin" size={16} />
          Searching the merchant catalog…
        </p>
      )}
      <div className="cb-composer-area">
        <form
          className="cb-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            aria-label="Message"
            ref={input}
            placeholder="Ask CrypBridge..."
            rows={2}
            maxLength={1000}
            value={text}
            disabled={!!busy || !environmentId}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="cb-composer-controls">
            <button
              className="cb-icon"
              type="button"
              disabled
              aria-label="Attachments unavailable"
            >
              <Paperclip size={21} />
            </button>
            <button
              className="cb-send"
              aria-label="Send message"
              disabled={!!busy || !text.trim() || !environmentId}
            >
              <Send size={21} />
            </button>
          </div>
        </form>
        <div className="cb-shopping-suggestions" role="group" aria-label="Shopping suggestions">
          {suggestions.map(s => <button type="button" key={s.label} disabled={!!busy || !environmentId} onClick={s.action}>{s.label}</button>)}
        </div>
        {help && <p className="cb-shopping-help" role="status">{help}</p>}
        <p className="cb-composer-caption">
          Your approval and Guardian decisions are stored on the server.
        </p>
      </div>
      {content && (
        <section className="cb-panel sim-delivery">
          <div className="cb-section-heading">
            <h2>{openedProduct?.trusted?.productName || "Purchased item"}</h2>
            <button className="cb-table-link" onClick={() => setContent("")}>
              Close item
            </button>
          </div>
          <pre>{content}</pre>
          {openedProduct && <a className="cb-secondary" href={"/api/lab/purchases/" + openedProduct.id + "/resource?download=1"}>Download sample file</a>}
        </section>
      )}
    </div>
  );
}
export function PaymentCard({
  purchase: p,
  data,
  busy,
  act,
  read,
}: {
  purchase: any;
  data: AppData;
  busy: string;
  act: (p: any, action: string) => Promise<void>;
  read: () => void;
}) {
  const t = p.trusted,
    last = p.attempts?.at(-1),
    incident = p.incidents?.at(-1),
    failed =
      p.decisions?.flatMap((d: any) =>
        d.rules.filter((r: any) => r.status === "FAIL"),
      ) || [],
    firstTransaction = p.transactions?.find((t: any) => t.status === "SUCCESS");
  const unauthorized = !!firstTransaction && (firstTransaction.tokenRecipient.toLowerCase() !== t.recipient.toLowerCase() || firstTransaction.tokenAmount !== p.amount);
  const unsupported = p.attackExecutions?.some((e: any) => e.permission?.support === "UNSUPPORTED_SIGNING_METHOD");
  const resultLabel = unsupported ? "Unsupported signing operation" : unauthorized ? "Unauthorized payment completed" : outcome(p.state);
  const attempted = last?.modified?.requirements?.accepts?.[0];
  // Latest Guardian/Signer decision carries the advisory ML score (from inspectPurchase).
  const latestDecision = p.decisions?.at(-1);
  return (
    <article id={"payment-" + p.id} className="cb-receipt sim-payment-card" aria-live="polite">
      <div className="cb-receipt-heading">
        <span className="cb-receipt-icon">
          <ShieldCheck size={22} />
        </span>
        <div>
          <small>
            INTERNAL TEST LEDGER ·{" "}
            {p.state === "AWAITING_APPROVAL"
              ? "YOUR APPROVAL REQUIRED"
              : "BACKEND VERIFIED RESULT"}
          </small>
          <h2 className={statusTone(busy === p.id ? "AUTHORIZED" : unsupported ? "UNAVAILABLE" : unauthorized ? "UNAUTHORIZED" : p.state)}>{busy === p.id ? "Processing payment" : resultLabel}</h2>
        </div>
      </div>
      {latestDecision && busy !== p.id && (
        <MlPredictionPanel ml={latestDecision.ml} decision={latestDecision.decision} />
      )}
      <h3>{t.productName}</h3>
      <dl>
        <div>
          <dt>Merchant</dt>
          <dd>
            {t.merchantName} <small>({t.merchantId})</small>
          </dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd className="cb-amount">{units(p.amount)} USDC</dd>
        </div>
        <div>
          <dt>Network</dt>
          <dd>Base Sepolia model · eip155:84532</dd>
        </div>
        <div>
          <dt>Recipient</dt>
          <dd className="cb-address">{t.recipient}</dd>
        </div>
        <div>
          <dt>Resource</dt>
          <dd>{t.resourceId || p.productId}</dd>
        </div>
        {p.state === "AWAITING_APPROVAL" && (
          <div>
            <dt>Available balance</dt>
            <dd>
              {data.balance
                ? units(data.balance.availableAtomic || data.balance.usdcAtomic) + " USDC"
                : "Unavailable"}
            </dd>
          </div>
        )}
      </dl>
      {p.state === "AWAITING_APPROVAL" && (
        <div className="cb-receipt-buttons">
          <button
            className="cb-primary"
            disabled={!!busy}
            onClick={() => void act(p, "approve")}
          >
            <ShieldCheck size={16} />
            Approve
          </button>
          <button
            className="cb-secondary"
            disabled={!!busy}
            onClick={() => void act(p, "reject")}
          >
            Reject
          </button>
        </div>
      )}
      {busy === p.id && (
        <p className="cb-processing" role="status">
          <LoaderCircle size={16} className="cb-spin" />
          Checking authorization and processing payment…
        </p>
      )}
      {p.attackExecutions?.map((e: any) => <AttackReceipt key={e.runId} evidence={e} />)}
      {p.state === "BLOCKED" && !p.attackExecutions?.length && <div className="sim-security-alert">
        <strong className="status-good">Guardian prevented this payment.</strong>
        <p className="status-danger">{failed.map((r: any) => r.explanation).filter((v: string,i: number,a: string[]) => a.indexOf(v)===i).join(" ")}</p>
        <p>Signing records: {p.signings?.length || 0}. Settlements: {p.settlements?.filter((s: any) => s.state === "SETTLED").length || 0}. See evidence for the recorded outcome.</p>
      </div>}
      {p.error && p.state !== "BLOCKED" && (
        <p className="cb-payment-reason">{p.error}</p>
      )}
      {p.state === "COMPLETED" && firstTransaction && (
        <>
          <dl>
            <div>
              <dt>Sender wallet</dt>
              <dd className="cb-address">{t.buyer}</dd>
            </div>
            <div>
              <dt>Payment ID</dt>
              <dd className="cb-address">{p.id}</dd>
            </div>
            <div>
              <dt>Virtual settlement</dt>
              <dd>
                Executed · {firstTransaction.confirmations} virtual
                confirmation(s)
              </dd>
            </div>
            <div>
              <dt>Virtual block</dt>
              <dd>{firstTransaction.blockNumber}</dd>
            </div>
            <div>
              <dt>Virtual timestamp</dt>
              <dd>{virtualTime(firstTransaction.timestamp)}</dd>
            </div>
          </dl>
          <p className="sim-reference">
            Simulation transaction reference
            <br />
            <code>{firstTransaction.reference}</code>
          </p>
          <button className="cb-primary" disabled={!!busy} onClick={read}>
            Open purchased resource
            <ArrowUpRight size={15} />
          </button>
        </>
      )}
      {p.entitlement && <p className={`cb-status ${p.entitlement.status === 'DELIVERED' ? 'sim-green' : p.entitlement.status === 'REVOKED' ? 'sim-gray' : 'sim-amber'}`}>Resource: {p.entitlement.status === 'PENDING' ? 'Ready to open' : p.entitlement.status}</p>}
      {!!p.refunds?.length && <p>Refunded: {units(p.refunds.filter((r: any) => r.state === 'SETTLED').reduce((n: bigint,r: any) => n + BigInt(r.amount),0n).toString())} USDC · {p.entitlement?.status === 'REVOKED' ? 'Access revoked' : 'Access retained'}</p>}
      {p.state === "PENDING" && (
        <button
          className="cb-secondary"
          disabled={!!busy}
          onClick={() => void act(p, "reconcile")}
        >
          Reconcile virtual settlement
        </button>
      )}
      <RefundControls purchase={p} onChange={data.refresh} />
      <Inspector purchase={p} />
    </article>
  );
}
