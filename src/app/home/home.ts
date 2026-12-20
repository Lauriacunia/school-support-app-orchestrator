import { Component } from '@angular/core';

@Component({
  selector: 'app-home',
  template: `
    <h2 class="text-4xl sm:text-5xl">Olá!</h2>
    <p class="font-hand mt-1 text-3xl text-accent-purple">O que vamos estudar hoje?</p>

    <article class="card-brutal mt-8 max-w-sm overflow-hidden">
      <div class="h-24 border-b-[3px] border-ink bg-subject-portugues"></div>
      <div class="flex flex-col items-start gap-3 p-5">
        <span class="pill-tag bg-subject-portugues">Português</span>
        <p class="font-display text-xl font-bold">18 dez – 4 jan</p>
        <button type="button" class="btn-primary">Ver semana <span aria-hidden="true">→</span></button>
      </div>
    </article>
  `,
})
export class Home {}
