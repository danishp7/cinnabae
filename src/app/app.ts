import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Backdrop } from './shared/ui/backdrop/backdrop';

@Component({
  selector: 'cb-root',
  imports: [RouterOutlet, Backdrop],
  template: '<cb-backdrop /><router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
