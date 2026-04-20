import React from "react";
import { Outlet } from "react-router-dom";
import { BHFormOcr } from "./BHFormOcr";

const BankAgentLayout: React.FC = () => {
  return (
    <div className="min-h-screen bg-transparent">
      <Outlet />
      {/* <BHFormOcr /> */}
    </div>
  );
};

export default BankAgentLayout;
