import React from 'react';
import { BrowserRouter as Router, Switch, Route } from 'react-router-dom';
import AdminDashboard from './pages/AdminDashboard';
import EventSimulator from './pages/EventSimulator';
import RuleManagement from './pages/RuleManagement';

function App() {
    return (
        <Router>
            <Switch>
                <Route exact path="/" component={AdminDashboard} />
                <Route path="/simulator" component={EventSimulator} />
                <Route path="/rules" component={RuleManagement} />
            </Switch>
        </Router>
    );
}

export default App;
