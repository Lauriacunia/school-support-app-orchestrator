import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="flex min-h-screen flex-col">
      <header class="border-b-[3px] border-ink bg-pastel-pink">
        <div class="mx-auto flex max-w-5xl items-center px-5 py-4">
          <a
            routerLink="/"
            class="font-display inline-flex min-h-11 items-center text-3xl font-extrabold sm:text-4xl"
          >
            Os Meus Trabalhos de Casa
          </a>
        </div>
      </header>
      <main class="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
        <router-outlet />
      </main>
      <footer class="mt-[250px] bg-ink text-white">
        <div class="mx-auto max-w-5xl px-6 py-10 text-left sm:px-8">
          <section
            aria-labelledby="footer-disclaimer-title"
            class="text-[15px] leading-relaxed text-neutral-300"
          >
            <h2 id="footer-disclaimer-title" class="font-display text-base text-neutral-300">
              Aviso
            </h2>
            <p class="mt-2">
              Este site foi criado sem fins lucrativos, com o único objetivo de ajudar as famílias
              portuguesas a acompanhar o processo de aprendizagem das suas crianças.
            </p>
            <p class="mt-2">
              Os conteúdos são gerados com inteligência artificial (IA) a partir do material
              educativo e podem conter erros. Em caso de dúvida, consulte a bibliografia oficial.
            </p>
          </section>
          <div class="mt-8 border-t border-white/25 pt-6">
            <p class="text-base text-neutral-300">
              Desenvolvido por
              <strong
                class="font-display block text-2xl font-extrabold text-white sm:inline sm:text-3xl"
                >Laura Acuña</strong
              >
            </p>
            <div class="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
              <a
                href="https://www.linkedin.com/in/lauriacunia"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-11 items-center gap-2 rounded-md px-1 font-bold text-white underline underline-offset-4 hover:text-pastel-yellow focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="size-5 shrink-0"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
                  />
                </svg>
                LinkedIn<span class="sr-only"> (abre num novo separador)</span>
              </a>
              <a
                href="https://github.com/Lauriacunia"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-11 items-center gap-2 rounded-md px-1 font-bold text-white underline underline-offset-4 hover:text-pastel-yellow focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="size-5 shrink-0"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
                  />
                </svg>
                GitHub<span class="sr-only"> (abre num novo separador)</span>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class App {}
