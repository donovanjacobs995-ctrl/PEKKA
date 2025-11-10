const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
const port = 3000;

// --- DATABASE CONNECTION ---
// IMPORTANT: Replace these with your actual database credentials
const dbConfig = {
  host: 'localhost',
  user: 'pekka_user',
  password: 'password',
  database: 'pekka_gear'
};

let connection;

async function connectToDatabase() {
    try {
        connection = await mysql.createConnection(dbConfig);
        console.log('Successfully connected to the MySQL database.');
    } catch (error) {
        console.error('Error connecting to MySQL database:', error);
        // Exit the process if the database connection fails
        process.exit(1);
    }
}


// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json());


// --- API ENDPOINTS ---

// Default route
app.get('/', (req, res) => {
  res.send('PEKKA Gear Company backend is running!');
});

// GET /api/products - Fetches all products from the database
app.get('/api/products', async (req, res) => {
    try {
        const [rows] = await connection.execute('SELECT * FROM products');
        res.json(rows);
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({ error: 'Failed to fetch products' });
    }
});

// POST /api/orders - Creates a new order
app.post('/api/orders', async (req, res) => {
    const { customer_name, total_amount, items } = req.body;

    if (!customer_name || !total_amount || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Invalid order data provided.' });
    }

    try {
        // Start a transaction
        await connection.beginTransaction();

        // 1. Insert into the `orders` table
        const orderQuery = 'INSERT INTO orders (customer_name, order_date, total_amount) VALUES (?, NOW(), ?)';
        const [orderResult] = await connection.execute(orderQuery, [customer_name, total_amount]);
        const newOrderId = orderResult.insertId;

        // 2. Insert each item into the `order_items` table
        const orderItemQuery = 'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ?';
        const orderItemsValues = items.map(item => [newOrderId, item.product_id, item.quantity, item.price]);

        await connection.query(orderItemQuery, [orderItemsValues]);

        // 3. Commit the transaction
        await connection.commit();

        res.status(201).json({ message: 'Order created successfully!', orderId: newOrderId });

    } catch (error) {
        // If anything goes wrong, roll back the transaction
        await connection.rollback();
        console.error('Error creating order:', error);
        res.status(500).json({ error: 'Failed to create order' });
    }
});

// GET /api/cart/:userId - Fetches the cart items for a specific user
app.get('/api/cart/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const [rows] = await connection.execute('SELECT c.cart_id, p.product_id, p.name, p.price, c.quantity, p.image_url, p.category FROM carts c JOIN products p ON c.product_id = p.product_id WHERE c.user_id = ?', [userId]);
        res.json(rows);
    } catch (error) {
        console.error('Error fetching cart:', error);
        res.status(500).json({ error: 'Failed to fetch cart' });
    }
});

// POST /api/cart - Adds an item to the cart
app.post('/api/cart', async (req, res) => {
    const { userId, productId, quantity } = req.body;
    try {
        const [rows] = await connection.execute('SELECT * FROM carts WHERE user_id = ? AND product_id = ?', [userId, productId]);
        if (rows.length > 0) {
            await connection.execute('UPDATE carts SET quantity = quantity + ? WHERE user_id = ? AND product_id = ?', [quantity, userId, productId]);
        } else {
            await connection.execute('INSERT INTO carts (user_id, product_id, quantity) VALUES (?, ?, ?)', [userId, productId, quantity]);
        }
        res.status(200).json({ message: 'Item added to cart' });
    } catch (error) {
        console.error('Error adding to cart:', error);
        res.status(500).json({ error: 'Failed to add to cart' });
    }
});

// PUT /api/cart/:cartId - Updates the quantity of a cart item
app.put('/api/cart/:cartId', async (req, res) => {
    const { cartId } = req.params;
    const { quantity } = req.body;
    try {
        await connection.execute('UPDATE carts SET quantity = ? WHERE cart_id = ?', [quantity, cartId]);
        res.status(200).json({ message: 'Cart item updated' });
    } catch (error) {
        console.error('Error updating cart item:', error);
        res.status(500).json({ error: 'Failed to update cart item' });
    }
});

// DELETE /api/cart/:cartId - Deletes a cart item
app.delete('/api/cart/:cartId', async (req, res) => {
    const { cartId } = req.params;
    try {
        await connection.execute('DELETE FROM carts WHERE cart_id = ?', [cartId]);
        res.status(200).json({ message: 'Cart item deleted' });
    } catch (error) {
        console.error('Error deleting cart item:', error);
        res.status(500).json({ error: 'Failed to delete cart item' });
    }
});

// --- SERVER INITIALIZATION ---
async function startServer() {
    await connectToDatabase();
    app.listen(port, () => {
        console.log(`Server listening at http://localhost:${port}`);
    });
}

startServer();
