import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CbButton, StickerCard } from '../../shared/ui';
import { SITE } from '../../core/site.config';

/** The first page a customer sees: what Cinnabae is, how ordering works, and one big button into the order flow. */
@Component({
  selector: 'cb-landing',
  imports: [RouterLink, CbButton, StickerCard],
  template: `
    <div class="wrap">
      <main>
        <section class="hero">
          <h1 class="sr-only">Cinnabae: handmade cinnamon rolls in {{ city }}</h1>
          <img class="logo" src="/logo/cinnabae-480.webp" srcset="/logo/cinnabae-480.webp 480w, /logo/cinnabae-960.webp 960w" sizes="(min-width: 282px) 250px, calc(100vw - 32px)" width="480" height="213" alt="Cinnabae" fetchpriority="high" />
          <p class="intro">Soft, gooey cinnamon rolls, shaped by hand and baked the day you order. We deliver anywhere in {{ city }}, or you can pick them up from us.</p>
          <div class="cta">
            <a cbBtn variant="gold" routerLink="/order">Place an order →</a>
            <a cbBtn variant="ghost" [href]="ig" target="_blank" rel="noopener"><svg class="ig" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r=".6" fill="currentColor"/></svg>Instagram</a>
            <small>Pick your day, choose your rolls, and your order is done in a couple of minutes.</small>
          </div>
        </section>

        <cb-card class="info">
          <h2>Delivery or pickup</h2>
          <p>Anywhere in {{ city }}, or collect from us. Rider fare is set by the delivery service and paid to the rider.</p>
        </cb-card>

        <cb-card class="info">
          <h2>How to order?</h2>
          <ol>
            <li><b>1</b> Pick a date</li>
            <li><b>2</b> Choose your rolls</li>
            <li><b>3</b> Send the payment screenshot</li>
          </ol>
          <p>We confirm it and bake it fresh.</p>
        </cb-card>
      </main>
      <footer class="foot">{{ brand }} · handmade cinnamon rolls in {{ city }}</footer>
    </div>
  `,
  styles: `
    :host { display: block; }
    .hero { display: flex; flex-direction: column; align-items: center; text-align: center; padding-top: 8px; margin: 0 0 30px; }
    .logo { width: min(100%, 250px); height: auto; margin: 32px 0 22px; }
    .intro { max-width: 46ch; margin: 0 0 22px; color: var(--muted); font-size: 13px; line-height: 1.5; }
    .cta { width: 100%; display: flex; flex-direction: column; align-items: stretch; gap: 4px; }
    .cta > a { text-align: center; }
    .ig { vertical-align: -4px; margin-right: 8px; }
    small { color: var(--muted); font-size: 13px; margin-top: 12px; }
    .info { margin-bottom: 16px; }
    .info h2 { font-size: 16px; margin: 0 0 8px; }
    .info p { color: var(--muted); font-size: 12px; }
    ol { list-style: none; padding: 0; margin: 0 0 10px; display: grid; gap: 8px; }
    li { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 700; }
    li b {
      display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%;
      background: var(--gold); color: var(--ink); font-size: 12px; font-weight: 700; flex-shrink: 0;
    }
    .foot { margin-top: 30px; text-align: center; font-size: 13px; color: var(--muted); }
    /* Short screens: tighten the spacing so the page fits without scrolling. */
    @media (max-height: 800px) {
      .logo { width: min(100%, 190px); margin: 12px 0 12px; }
      .intro { margin-bottom: 14px; }
      .hero { margin-bottom: 16px; }
      .info { margin-bottom: 10px; }
      .foot { margin-top: 14px; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {
  protected readonly brand = SITE.brand;
  protected readonly city = SITE.city;
  protected readonly ig = SITE.instagram;
}
