import React from "react";
import { Outlet } from "react-router-dom";

const InsuranceAgentLayout: React.FC = () => {
    return (
        <div className="min-h-screen bg-transparent">
            <Outlet />
        </div>
    );
};

export default InsuranceAgentLayout;
