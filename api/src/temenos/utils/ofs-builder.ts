
export const buildOFS = (application: string, operation: string, fields: any) => {
    let ofs = `${application},${operation}//`;

    for (const [key, value] of Object.entries(fields)) {
        ofs += `${key}::${value}/`;
    }

    return ofs;
};
