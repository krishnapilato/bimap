import { Injectable, signal } from '@angular/core';
import { Neighbourhood } from '../../core/api';

/** The user's list and its answers; it outlives the card, so a look at a record does not lose them. */
@Injectable()
export class ListState {
  readonly file = signal<File | null>(null);
  readonly places = signal<Neighbourhood[]>([]);
  /** How far around each place to look, in metres. */
  readonly radius = signal(200);
}
