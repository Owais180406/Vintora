import { motion } from 'framer-motion';
import { Heart, Play, ArrowUpRight } from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { AtelierStagger, AtelierStaggerItem } from './MotionPrimitives.tsx';
import { formatMoney } from '../lib/currency.ts';
import type { CurrencyCode, ProductSummary, ShoppableVideoView } from '../types.ts';

interface StoriesViewProps {
  videos: ShoppableVideoView[];
  products: ProductSummary[];
  currency: CurrencyCode;
  onLike: (videoId: number) => void;
  onSelectProduct: (product: ProductSummary) => void;
  onQuickAdd: (product: ProductSummary) => void;
}

export function StoriesView({
  videos,
  products,
  currency,
  onLike,
  onSelectProduct,
  onQuickAdd,
}: StoriesViewProps) {
  const byId = new Map(products.map((p) => [p.id, p]));

  return (
    <div className="bg-[#EFE9DF]">
      {/* Burgundy Editorial Banner */}
      <div className="vintora-ambient-burgundy border-b border-[#C9A46B]/25">
        <div className="vintora-container py-12 lg:py-16 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="vintora-kicker-gold">Atelier Dispatches · Shoppable Stories</p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl text-[#F7F3EC]">
              Inside Independent Workshops
            </h1>
          </div>
          <p className="text-sm text-[#E2D6C8] max-w-md leading-relaxed">
            Editorial previews linked directly to live PostgreSQL catalog listings. Connect external object storage to host full MP4 video reels.
          </p>
        </div>
      </div>

      <section className="vintora-container py-12 lg:py-14">
        <AtelierStagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {videos.map((video) => {
            const linked = byId.get(video.productId);
            return (
              <AtelierStaggerItem key={video.id}>
              <article
                className="group flex flex-col h-full bg-[#FCFBF8] border border-[#DCD2C2] rounded-[6px] overflow-hidden shadow-[0_6px_22px_rgba(22,18,15,0.08)] hover:-translate-y-1 hover:border-[#B18A4F] transition-all duration-300"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#16120F]">
                  <EditorialImage
                    src={video.posterUrl}
                    alt={video.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16120F]/88 via-[#16120F]/22 to-transparent" />

                  <div className="absolute top-3 left-3 flex items-center gap-1.5 text-[11px] font-medium text-[#F7F3EC] bg-[#16120F]/70 backdrop-blur-sm border border-[#C9A46B]/35 rounded-[3px] px-2.5 py-1">
                    <Play className="w-3 h-3 fill-[#DFC08A] text-[#DFC08A]" />
                    <span className="tabular-nums">{video.durationLabel}</span>
                  </div>

                  <div className="absolute bottom-3.5 left-3.5 right-3.5 text-[#F7F3EC]">
                    <p className="text-[11px] text-[#DFC08A]">
                      {video.sellerName} · {video.sellerCountry}
                    </p>
                    <h2 className="mt-1 font-display text-lg leading-snug text-[#F7F3EC]">
                      {video.title}
                    </h2>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <p className="text-xs text-[#4E433A] leading-relaxed">{video.caption}</p>

                  <div className="pt-3 border-t border-[#E6DDD0] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#16120F] truncate pr-2">
                        {video.productTitle}
                      </span>
                      <span className="tabular-nums font-semibold text-[#4A1F24] shrink-0">
                        {formatMoney(video.productPriceCents, currency)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={() => onLike(video.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs border border-[#DCD2C2] rounded-[4px] hover:border-[#8A653A] hover:bg-[#EDE4D4] transition-colors text-[#16120F] tabular-nums"
                      >
                        <Heart className="w-3.5 h-3.5 text-[#8A653A]" />
                        {video.likesCount}
                      </motion.button>

                      {linked && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(linked)}
                            className="vintora-btn-secondary min-h-[36px] py-1 px-3 text-xs"
                          >
                            View
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickAdd(linked)}
                            className="vintora-btn-primary min-h-[36px] py-1 px-3.5 text-xs"
                          >
                            Add
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
              </AtelierStaggerItem>
            );
          })}
        </AtelierStagger>
      </section>
    </div>
  );
}
