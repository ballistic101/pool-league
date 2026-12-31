import ErrorPage from './error-page/ErrorPage';
import Root from './root/Root';
import Main from './main/Main';
import { createBrowserRouter } from 'react-router-dom';

export const routes = createBrowserRouter([
    {
        path: '/',
        element: <Root />,
        errorElement: <ErrorPage />,
        children: [
            {
                index: true,
                element: <Main />
            }
            
        ]
    }
]);
