const fs = require('fs');
const pg = require('pg');
const url = require('url');

const config = {
    user: "postgres",
    password: "postgres",
    host: "78.27.236.56",
    port: 5432,
    database: "postgres",
};

const client = new pg.Client(config);
client.connect(function (err) {
    if (err)
        throw err;
    client.query("SELECT VERSION()", [], function (err, result) {
        if (err)
            throw err;

        console.log(result.rows[0].version);
        client.end(function (err) {
            if (err)
                throw err;
        });
    });
});