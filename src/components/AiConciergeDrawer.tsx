import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Send, X, Compass, ImagePlus, Trash2 } from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { renderVintoraText } from './VintoraLogo.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/currency.ts';
import type { AiChatMessage, CartItemView, CurrencyCode, ProductSummary } from '../types.ts';

interface AiConciergeDrawerProps {
  open: boolean;
  initialPrompt?: string | null;
  currency: CurrencyCode;
  countryCode: string;
  language?: string;
  fxRates: Record<string, number>;
  cartItems: CartItemView[];
  isSignedIn: boolean;
  onClose: () => void;
  onSelectProduct: (product: ProductSummary) => void;
  onQuickAdd: (product: ProductSummary) => void;
}

const WELCOME_MSG: AiChatMessage = {
  role: 'assistant',
  text: 'Welcome to Vintora Concierge. Ask about products, budgets, country payment options, or your orders (when signed in) — or upload a photo to search visually against our live catalog.',
  createdAt: Date.now(),
};

const STARTER_PROMPTS = [
  'Compare your audio hardware and chronograph watch',
  'What payment options work in my selected country?',
  'Recommend items based on what is in my cart',
  'Check the status of my recent orders',
];

export function AiConciergeDrawer({
  open,
  initialPrompt = null,
  currency,
  countryCode,
  language = 'en',
  fxRates,
  cartItems,
  isSignedIn,
  onClose,
  onSelectProduct,
  onQuickAdd,
}: AiConciergeDrawerProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp' | null>(
    null,
  );
  const fileRef = useRef<HTMLInputElement | null>(null);
  const rate = fxRates[currency];

  useEffect(() => {
    if (!open || !isSignedIn || historyLoaded) return;
    authFetch('/api/ai/assistant/history')
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const saved = (data.messages ?? []) as AiChatMessage[];
        if (saved.length > 0) {
          setMessages([WELCOME_MSG, ...saved]);
        }
        setHistoryLoaded(true);
      })
      .catch(() => setHistoryLoaded(true));
  }, [open, isSignedIn, historyLoaded]);

  useEffect(() => {
    if (!isSignedIn) {
      setHistoryLoaded(false);
      setMessages([WELCOME_MSG]);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
    }
  }, [open, initialPrompt]);

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx > 0) {
        setImagePreview(result);
        setImageBase64(result.slice(commaIdx + 1));
        setImageMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
      }
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageBase64(null);
    setImageMimeType(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleClearHistory = async () => {
    if (isSignedIn) {
      await authFetch('/api/ai/assistant/history', { method: 'DELETE' }).catch(() => {});
    }
    setMessages([WELCOME_MSG]);
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim() || (imageBase64 ? 'Find similar items to this image in your catalog.' : '');
    if (!trimmed || loading) return;

    const userMsg: AiChatMessage = {
      role: 'user',
      text: trimmed,
      imagePreview: imagePreview ?? undefined,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    const payloadImage = imageBase64;
    const payloadMime = imageMimeType;
    clearImage();
    setLoading(true);

    try {
      const res = await authFetch('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          country: countryCode,
          currency,
          language,
          cartItems: cartItems.slice(0, 12).map((c) => ({
            title: c.title,
            priceUsd: Number((c.priceCents / 100).toFixed(2)),
            quantity: c.quantity,
          })),
          imageBase64: payloadImage ?? undefined,
          imageMimeType: payloadMime ?? undefined,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        recommendedProducts?: ProductSummary[];
        error?: string;
      };

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.error || 'I could not reach the concierge service. Please try again.',
            createdAt: Date.now(),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.reply || 'Here are the matching pieces from our live catalog.',
            recommendedProducts: data.recommendedProducts ?? [],
            createdAt: Date.now(),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'A network error interrupted your request. Please try again.',
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="AI Shopping Concierge"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-[#100D0B]/62 backdrop-blur-[3px]"
            onClick={onClose}
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg bg-[#F7F3EC] dark:bg-[#181410] border-l border-[#3D3027] h-full flex flex-col shadow-2xl"
          >
        <div className="flex items-center justify-between px-6 py-4 bg-[#232B24] text-[#F7F3EC] border-b border-[#C9A46B]/30">
          <div className="flex items-center gap-2.5">
            <Compass className="w-4 h-4 text-[#DFC08A]" />
            <div>
              <h2 className="font-display text-xl text-[#F7F3EC] leading-none">
                Personal Shopping Concierge
              </h2>
              <p className="text-[11px] text-[#C7C9BE] mt-0.5">
                {countryCode} · {currency} · {language.toUpperCase()} · {cartItems.length} in cart
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="p-1.5 text-[#C7C9BE] hover:text-white"
                title="Clear conversation"
                aria-label="Clear conversation history"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#D0CFC4] hover:text-white"
              aria-label="Close concierge"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.map((msg, i) => (
            <div
              key={`${msg.createdAt}-${i}`}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] px-4 py-3 text-sm leading-relaxed rounded-[6px] ${
                  msg.role === 'user'
                    ? 'bg-[#16120F] text-[#F7F3EC] border border-[#3D3027]'
                    : 'bg-[#FCFBF8] dark:bg-[#221C17] text-[#1D1713] dark:text-[#F4EDE2] border border-[#DCD2C2] dark:border-[#3D3027] shadow-sm'
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Uploaded visual search"
                    className="w-40 h-28 object-cover rounded-[4px] mb-2 border border-[#C9A46B]/30"
                  />
                )}
                <p className="whitespace-pre-line">{renderVintoraText(msg.text)}</p>
              </div>

              {msg.recommendedProducts && msg.recommendedProducts.length > 0 && (
                <div className="mt-3 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {msg.recommendedProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className="rounded-[6px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#221C17] flex flex-col overflow-hidden shadow-sm hover:border-[#B18A4F] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(prod);
                        }}
                        className="aspect-[4/3] w-full bg-[#EFE9DF] dark:bg-[#14110E] overflow-hidden"
                      >
                        <EditorialImage src={prod.imageUrl} alt={prod.title} />
                      </button>
                      <div className="p-3 flex flex-col gap-1 flex-1">
                        <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">{prod.brand}</p>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectProduct(prod);
                          }}
                          className="text-left text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC] hover:text-[#8A653A]"
                        >
                          {prod.title}
                        </button>
                        <div className="mt-auto pt-2 flex items-center justify-between">
                          <span className="text-xs font-semibold tabular-nums text-[#16120F] dark:text-[#DFC08A]">
                            {formatMoney(prod.priceCents, currency, rate)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onQuickAdd(prod)}
                            className="text-[11px] font-semibold text-[#4A1F24] dark:text-[#DFC08A] hover:underline"
                          >
                            Add to Bag
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="text-xs text-[#4E433A] dark:text-[#D6CBB9] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px] px-4 py-3">
              Checking live catalog pricing, regional options, and availability...
            </div>
          )}

          {messages.length === 1 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs font-medium text-[#706256] dark:text-[#A89A8A]">
                Suggested inquiries
              </p>
              <div className="flex flex-col gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="text-left px-3.5 py-2.5 text-xs rounded-[4px] bg-[#FCFBF8] dark:bg-[#221C17] border border-[#DCD2C2] dark:border-[#3D3027] text-[#1D1713] dark:text-[#F4EDE2] hover:border-[#8A653A] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-[#DCD2C2] dark:border-[#3D3027] p-4 bg-[#16120F] space-y-2">
          {imagePreview && (
            <div className="flex items-center gap-3 p-2 rounded-[4px] bg-[#211A15] border border-[#C9A46B]/35 text-xs text-[#E9DFD0]">
              <img src={imagePreview} alt="Preview" className="w-10 h-10 object-cover rounded-[3px]" />
              <span className="flex-1 truncate">Image ready for visual catalog search</span>
              <button
                type="button"
                onClick={clearImage}
                className="text-[#B5A796] hover:text-white"
                aria-label="Remove image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleImagePick(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3 py-2.5 rounded-[4px] border border-[#C9A46B]/35 text-[#DFC08A] hover:bg-[#2B211B] transition-colors shrink-0"
              title="Visual search with a photo"
              aria-label="Upload image for visual search"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about items, orders, payments, or upload a photo..."
              className="vintora-input-dark flex-1 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !imageBase64)}
              className="vintora-btn-gold px-4 py-2.5"
              aria-label="Send inquiry"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
