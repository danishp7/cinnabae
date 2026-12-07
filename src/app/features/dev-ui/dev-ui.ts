import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import {
  BakingTray, BrandHeader, CbButton, CbHl, ConfirmModal, CountdownPill, ORDER_STEP_LABELS,
  PillToggle, QtyStepper, ReceiptDrop, SkeletonRow, StickerCard,
} from '../../shared/ui';

/** M2 showcase: every shared component in one phone-width column, to compare against the artifact. Not reachable on cinnabaepk.com. */
@Component({
  selector: 'cb-dev-ui',
  imports: [BakingTray, BrandHeader, CbButton, CbHl, ConfirmModal, CountdownPill, PillToggle, QtyStepper, ReceiptDrop, SkeletonRow, StickerCard],
  templateUrl: './dev-ui.html',
  styleUrl: './dev-ui.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DevUi {
  protected readonly step = signal(1);
  protected readonly stepLabel = computed(() => ORDER_STEP_LABELS[this.step() - 1]);

  protected readonly classic = signal(2);
  protected readonly biscoff = signal(0);
  protected readonly total = computed(() => this.classic() * 450 + this.biscoff() * 550);

  protected readonly mode = signal<'delivery' | 'pickup'>('delivery');
  protected readonly modeOptions = [
    { value: 'delivery' as const, label: 'Delivery' },
    { value: 'pickup' as const, label: 'Pickup' },
  ];

  protected readonly expiresAt = signal(Date.now() + 10 * 60_000);
  protected readonly expiredCount = signal(0);

  protected readonly modalOpen = signal(false);
  protected readonly lastAction = signal('—');

  protected readonly receipt = signal<File | null>(null);
  protected readonly receiptInfo = computed(() => {
    const f = this.receipt();
    return f ? `${f.name} · ${(f.size / 1024).toFixed(0)} KB · ${f.type}` : 'No file yet';
  });

  protected next() { this.step.update(s => (s % 4) + 1); }
  protected startHold(ms: number) { this.expiresAt.set(Date.now() + ms); }
}
