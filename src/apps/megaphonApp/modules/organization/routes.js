import OrganizationApp from './OrganizationApp';
import OrganizationPage from './views/OrganizationPage';
// import OrganizationDetails from './views/OrganizationDetails';
import OrganizationEdit from './views/OrganizationEdit';
// import JoinOrgPage from './views/JoinOrgPage.vue';

export const organizationRoutes = [
  {
    path: '/organization',
    component: OrganizationApp,
    children: [
      {
        name: 'OrganizationPage',
        path: '/',
        component: OrganizationPage
      },
      {
        name: 'OrganizationEdit',
        path: 'edit/:id?',
        component: OrganizationEdit
      },
      // {
      //   name: 'JoinOrgPage',
      //   path: 'join-organization',
      //   component: JoinOrgPage
      // },
      // {
      //   name: 'OrganizationDetails',
      //   path: ':id',
      //   component: OrganizationDetails
      // }
    ]
  }
]