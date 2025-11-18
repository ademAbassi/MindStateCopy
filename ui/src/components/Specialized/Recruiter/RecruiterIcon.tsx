import React from 'react';
import { DocumentTextIcon, MagnifyingGlassIcon, UserIcon } from '@heroicons/react/24/outline';

const RecruiterIcon = () => {
  return (
    <div className="flex items-center space-x-2 text-blue-600">
      <DocumentTextIcon className="h-6 w-6" />
      <MagnifyingGlassIcon className="h-6 w-6" />
      
    </div>
  );
};

export default RecruiterIcon;
