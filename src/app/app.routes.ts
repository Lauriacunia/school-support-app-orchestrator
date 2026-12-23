import { Routes } from '@angular/router';
import { Home } from './home/home';
import { QuizPage } from './quiz/quiz-page';
import { StudyCardsPage } from './study/study-cards-page';
import { WeekDetail } from './week/week-detail';

export const routes: Routes = [
  { path: '', component: Home, title: 'Os Meus Trabalhos de Casa' },
  // The title of the week page is set by the component, once the week is loaded.
  { path: 'semanas/:weekId', component: WeekDetail },
  // The title is set by the component, once the activity is loaded.
  { path: 'semanas/:weekId/brincar/:activityId', component: QuizPage },
  // The title is set by the component, once the cards are loaded.
  { path: 'semanas/:weekId/estudar', component: StudyCardsPage },
  { path: '**', redirectTo: '' },
];
