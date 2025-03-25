import React from 'react';
import { Line } from 'react-chartjs-2';

const CryptoChart = ({ data }) => {
    if (!data) {
        return <div></div>;
    }

    return (
        <div>
            <Line data={data} />
        </div>
    );
};

export default CryptoChart; 